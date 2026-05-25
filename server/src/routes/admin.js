import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { body, param, query, validationResult } from 'express-validator';
import { User } from '../models/User.js';
import { Room } from '../models/Room.js';
import { ResidentAssignment } from '../models/ResidentAssignment.js';
import { Bill } from '../models/Bill.js';
import { authRequired, roleAllowed, loadUser } from '../middleware/auth.js';
import { computeAttendanceShares } from '../utils/billCalculator.js';
import { calculateTieredTariffAmount } from '../utils/tariffCalculator.js';

const router = Router();
router.use(authRequired, roleAllowed('admin'), loadUser);

function parseTariffSlabsInput(text) {
  if (!text || !String(text).trim()) return null;
  const lines = String(text)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const slabs = lines
    .map((line) => {
      const [uptoRaw, rateRaw] = line.split(':').map((x) => x?.trim());
      const rate = Number(rateRaw);
      if (!Number.isFinite(rate) || rate < 0) return null;
      const uptoUnits = uptoRaw?.toLowerCase() === 'inf' ? null : Number(uptoRaw);
      if (uptoUnits != null && (!Number.isFinite(uptoUnits) || uptoUnits <= 0)) return null;
      return { uptoUnits, ratePerUnit: rate };
    })
    .filter(Boolean);
  return slabs.length ? slabs : null;
}

router.get('/stats', async (_req, res) => {
  const [residents, managers, rooms, bills] = await Promise.all([
    User.countDocuments({ role: 'resident', isActive: true }),
    User.countDocuments({ role: 'manager', isActive: true }),
    Room.countDocuments({ isActive: true }),
    Bill.countDocuments(),
  ]);
  res.json({ residents, managers, rooms, bills });
});

router.get('/managers', async (_req, res) => {
  const list = await User.find({ role: 'manager' }).select('-passwordHash').sort({ createdAt: -1 }).lean();
  res.json(list);
});

router.post(
  '/managers',
  body('email').isEmail().normalizeEmail(),
  body('password').isString().isLength({ min: 6 }),
  body('name').isString().trim().notEmpty(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    const { email, password, name, phone } = req.body;
    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) return res.status(409).json({ message: 'Email already registered' });
    const passwordHash = await bcrypt.hash(password, 10);
    const u = await User.create({
      email: email.toLowerCase(),
      passwordHash,
      name,
      phone: phone || '',
      role: 'manager',
    });
    res.status(201).json({ id: u._id, email: u.email, name: u.name, role: u.role });
  }
);

router.delete('/managers/:id', param('id').isMongoId(), async (req, res) => {
  const u = await User.findById(req.params.id);
  if (!u || u.role !== 'manager') return res.status(404).json({ message: 'Manager not found' });
  u.isActive = false;
  await u.save();
  res.json({ ok: true });
});

router.get('/residents', async (_req, res) => {
  const list = await User.find({ role: 'resident' }).select('-passwordHash').sort({ createdAt: -1 }).lean();
  const assigns = await ResidentAssignment.find({ isCurrent: true }).populate('roomId').lean();
  const roomByUser = {};
  assigns.forEach((a) => {
    roomByUser[a.userId.toString()] = a.roomId;
  });
  res.json(
    list.map((r) => ({
      ...r,
      room: roomByUser[r._id.toString()] || null,
    }))
  );
});

router.post(
  '/residents',
  body('email').isEmail().normalizeEmail(),
  body('password').isString().isLength({ min: 6 }),
  body('name').isString().trim().notEmpty(),
  body('roomId').optional().isMongoId(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    const { email, password, name, phone, roomId } = req.body;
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
    if (roomId) {
      const room = await Room.findById(roomId);
      if (!room) return res.status(400).json({ message: 'Invalid room' });
      await ResidentAssignment.updateMany({ userId: u._id, isCurrent: true }, { isCurrent: false });
      await ResidentAssignment.create({ userId: u._id, roomId, isCurrent: true });
    }
    res.status(201).json({ id: u._id, email: u.email, name: u.name, role: u.role });
  }
);

router.patch(
  '/residents/:id/room',
  param('id').isMongoId(),
  body('roomId').isMongoId(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    const u = await User.findById(req.params.id);
    if (!u || u.role !== 'resident') return res.status(404).json({ message: 'Resident not found' });
    const room = await Room.findById(req.body.roomId);
    if (!room?.isActive) return res.status(400).json({ message: 'Invalid room' });
    await ResidentAssignment.updateMany({ userId: u._id, isCurrent: true }, { isCurrent: false });
    await ResidentAssignment.create({ userId: u._id, roomId: room._id, isCurrent: true });
    res.json({ ok: true });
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

router.get('/rooms', async (_req, res) => {
  const rooms = await Room.find().sort({ code: 1 }).lean();
  const counts = await ResidentAssignment.aggregate([
    { $match: { isCurrent: true } },
    { $group: { _id: '$roomId', n: { $sum: 1 } } },
  ]);
  const nMap = Object.fromEntries(counts.map((c) => [c._id.toString(), c.n]));
  res.json(rooms.map((r) => ({ ...r, occupantCount: nMap[r._id.toString()] || 0 })));
});

router.post(
  '/rooms',
  body('code').isString().trim().notEmpty(),
  body('monthlyEbAmount').optional().isFloat({ min: 0 }),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    try {
      const room = await Room.create({
        code: req.body.code.trim(),
        name: req.body.name || '',
        floor: req.body.floor || '',
        capacity: Number(req.body.capacity) || 4,
        monthlyEbAmount: Number(req.body.monthlyEbAmount) || 0,
        defaultMonthlyUnits: Number(req.body.defaultMonthlyUnits) || 0,
        tariffSlabs:
          parseTariffSlabsInput(req.body.tariffSlabsText) || req.body.tariffSlabs || undefined,
      });
      res.status(201).json(room);
    } catch (e) {
      if (e.code === 11000) return res.status(409).json({ message: 'Room code already exists' });
      throw e;
    }
  }
);

router.patch(
  '/rooms/:id',
  param('id').isMongoId(),
  body('monthlyEbAmount').optional().isFloat({ min: 0 }),
  async (req, res) => {
    const room = await Room.findById(req.params.id);
    if (!room) return res.status(404).json({ message: 'Room not found' });
    const { name, floor, capacity, monthlyEbAmount, isActive } = req.body;
    if (name != null) room.name = name;
    if (floor != null) room.floor = floor;
    if (capacity != null) room.capacity = Number(capacity);
    if (monthlyEbAmount != null) room.monthlyEbAmount = Number(monthlyEbAmount);
    if (req.body.defaultMonthlyUnits != null) room.defaultMonthlyUnits = Number(req.body.defaultMonthlyUnits);
    const parsedSlabs = parseTariffSlabsInput(req.body.tariffSlabsText);
    if (parsedSlabs) room.tariffSlabs = parsedSlabs;
    if (Array.isArray(req.body.tariffSlabs) && req.body.tariffSlabs.length) room.tariffSlabs = req.body.tariffSlabs;
    if (isActive != null) room.isActive = Boolean(isActive);
    await room.save();
    res.json(room);
  }
);

router.delete('/rooms/:id', param('id').isMongoId(), async (req, res) => {
  const room = await Room.findById(req.params.id);
  if (!room) return res.status(404).json({ message: 'Room not found' });
  const occ = await ResidentAssignment.countDocuments({ roomId: room._id, isCurrent: true });
  if (occ > 0) return res.status(400).json({ message: 'Room has residents; reassign or remove them first' });
  await Room.deleteOne({ _id: room._id });
  res.json({ ok: true });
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
