import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { body, param, query, validationResult } from 'express-validator';
import { User } from '../models/User.js';
import { Room } from '../models/Room.js';
import { ResidentAssignment } from '../models/ResidentAssignment.js';
import { Attendance } from '../models/Attendance.js';
import { Bill } from '../models/Bill.js';
import { authRequired, roleAllowed, loadUser } from '../middleware/auth.js';
import { computeAttendanceShares } from '../utils/billCalculator.js';
import { calculateTieredTariffAmount } from '../utils/tariffCalculator.js';

const router = Router();
router.use(authRequired, roleAllowed('manager'), loadUser);

router.get('/dashboard', async (_req, res) => {
  const [rooms, residents, today] = await Promise.all([
    Room.countDocuments({ isActive: true }),
    User.countDocuments({ role: 'resident', isActive: true }),
    new Date().toISOString().slice(0, 10),
  ]);
  const markedToday = await Attendance.countDocuments({ date: today });
  res.json({ rooms, residents, attendanceMarkedToday: markedToday });
});

router.get('/rooms', async (_req, res) => {
  const rooms = await Room.find({ isActive: true }).sort({ code: 1 }).lean();
  const counts = await ResidentAssignment.aggregate([
    { $match: { isCurrent: true } },
    { $group: { _id: '$roomId', n: { $sum: 1 } } },
  ]);
  const nMap = Object.fromEntries(counts.map((c) => [c._id.toString(), c.n]));
  res.json(rooms.map((r) => ({ ...r, occupantCount: nMap[r._id.toString()] || 0 })));
});

router.get('/rooms/:id/residents', param('id').isMongoId(), async (req, res) => {
  const assigns = await ResidentAssignment.find({ roomId: req.params.id, isCurrent: true })
    .populate('userId')
    .lean();
  const users = assigns.map((a) => a.userId).filter(Boolean);
  res.json(users);
});

router.post(
  '/residents',
  body('email').isEmail().normalizeEmail(),
  body('password').isString().isLength({ min: 6 }),
  body('name').isString().trim().notEmpty(),
  body('roomId').isMongoId(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    const { email, password, name, phone, roomId } = req.body;
    const room = await Room.findById(roomId);
    if (!room?.isActive) return res.status(400).json({ message: 'Invalid room' });
    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) return res.status(409).json({ message: 'Email already registered' });
    const passwordHash = await bcrypt.hash(password, 10);
    const u = await User.create({
      email: email.toLowerCase(),
      passwordHash,
      name,
      phone: phone || '',
      role: 'resident',
    });
    await ResidentAssignment.updateMany({ userId: u._id, isCurrent: true }, { isCurrent: false });
    await ResidentAssignment.create({ userId: u._id, roomId, isCurrent: true });
    res.status(201).json({ id: u._id, email: u.email, name: u.name, role: u.role });
  }
);

router.delete('/residents/:id', param('id').isMongoId(), async (req, res) => {
  const u = await User.findById(req.params.id);
  if (!u || u.role !== 'resident') return res.status(404).json({ message: 'Resident not found' });
  u.isActive = false;
  await u.save();
  await ResidentAssignment.updateMany({ userId: u._id, isCurrent: true }, { isCurrent: false });
  res.json({ ok: true });
});

router.post(
  '/attendance',
  body('roomId').isMongoId(),
  body('date').matches(/^\d{4}-\d{2}-\d{2}$/),
  body('entries').isArray({ min: 1 }),
  body('entries.*.userId').isMongoId(),
  body('entries.*.present').isBoolean(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    const { roomId, date, entries } = req.body;
    const room = await Room.findById(roomId);
    if (!room) return res.status(404).json({ message: 'Room not found' });

    for (const e of entries) {
      const inRoom = await ResidentAssignment.findOne({
        userId: e.userId,
        roomId,
        isCurrent: true,
      });
      if (!inRoom) continue;
      await Attendance.findOneAndUpdate(
        { userId: e.userId, date },
        {
          userId: e.userId,
          roomId,
          date,
          present: e.present,
          markedBy: req.userId,
        },
        { upsert: true, new: true }
      );
    }
    res.json({ ok: true });
  }
);

router.get('/attendance', query('roomId').isMongoId(), query('date').matches(/^\d{4}-\d{2}-\d{2}$/), async (req, res) => {
  const { roomId, date } = req.query;
  const rows = await Attendance.find({ roomId, date }).lean();
  res.json(rows);
});

router.post(
  '/bills/calculate',
  body('roomId').isMongoId(),
  body('periodStart').matches(/^\d{4}-\d{2}-\d{2}$/),
  body('periodEnd').matches(/^\d{4}-\d{2}-\d{2}$/),
  body('totalAmount').optional().isFloat({ min: 0 }),
  body('totalUnits').optional().isFloat({ min: 0 }),
  body('previousReading').optional().isFloat({ min: 0 }),
  body('currentReading').optional().isFloat({ min: 0 }),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    const { roomId, periodStart, periodEnd } = req.body;
    const room = await Room.findById(roomId);
    if (!room) return res.status(404).json({ message: 'Room not found' });
    const previousReading =
      req.body.previousReading != null && req.body.previousReading !== ''
        ? Number(req.body.previousReading)
        : null;
    const currentReading =
      req.body.currentReading != null && req.body.currentReading !== ''
        ? Number(req.body.currentReading)
        : null;
    if ((previousReading == null) !== (currentReading == null)) {
      return res.status(400).json({ message: 'Provide both previous and current readings' });
    }
    if (previousReading != null && currentReading < previousReading) {
      return res.status(400).json({ message: 'Current reading must be greater than or equal to previous reading' });
    }
    const usageUnits = previousReading != null ? currentReading - previousReading : null;
    const totalUnits =
      usageUnits != null
        ? usageUnits
        : req.body.totalUnits != null
          ? Number(req.body.totalUnits)
          : Number(room.defaultMonthlyUnits) || 0;
    let totalAmount = 0;
    let amountSource = 'manual';
    let tariffBreakdown = [];
    if (req.body.totalAmount != null) {
      totalAmount = Number(req.body.totalAmount);
      amountSource = 'manual';
    } else if (totalUnits > 0 && Array.isArray(room.tariffSlabs) && room.tariffSlabs.length > 0) {
      const tiered = calculateTieredTariffAmount(totalUnits, room.tariffSlabs);
      totalAmount = tiered.totalAmount;
      tariffBreakdown = tiered.breakdown;
      amountSource = 'tiered-tariff';
    } else {
      totalAmount = Number(room.monthlyEbAmount) || 0;
      amountSource = 'room-default';
    }
    if (totalAmount <= 0) return res.status(400).json({ message: 'Set totalAmount or room monthly EB amount' });

    const { lines, usedDefaultFullAttendance } = await computeAttendanceShares({
      roomId: room._id,
      periodStart,
      periodEnd,
      totalAmount,
    });
    if (!lines.length) return res.status(400).json({ message: 'No active residents in room' });

    await Bill.deleteMany({ roomId, periodStart, periodEnd });
    const bill = await Bill.create({
      roomId,
      periodStart,
      periodEnd,
      totalAmount,
      totalUnits,
      amountSource,
      tariffBreakdown,
      lines,
      generatedBy: req.userId,
      status: 'final',
    });
    res.status(201).json({
      bill,
      meta: { usedDefaultFullAttendance, amountSource, totalUnits, previousReading, currentReading, usageUnits },
    });
  }
);

router.get('/bills', query('roomId').optional().isMongoId(), async (req, res) => {
  const q = {};
  if (req.query.roomId) q.roomId = req.query.roomId;
  const list = await Bill.find(q).populate('roomId').sort({ createdAt: -1 }).limit(200).lean();
  res.json(list);
});

export default router;
