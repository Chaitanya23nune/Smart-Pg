import { Router } from 'express';
import { body, param, query, validationResult } from 'express-validator';
import Stripe from 'stripe';
import { ResidentAssignment } from '../models/ResidentAssignment.js';
import { Attendance } from '../models/Attendance.js';
import { Bill } from '../models/Bill.js';
import { Payment } from '../models/Payment.js';
import { authRequired, roleAllowed, loadUser } from '../middleware/auth.js';
import { buildBillPdfBuffer } from '../utils/pdfBill.js';

const router = Router();
router.use(authRequired, roleAllowed('resident'), loadUser);

async function getMyRoom(userId) {
  const a = await ResidentAssignment.findOne({ userId, isCurrent: true }).populate('roomId').lean();
  return a;
}

router.get('/dashboard', async (req, res) => {
  const a = await getMyRoom(req.userId);
  if (!a?.roomId) return res.json({ room: null, recentAttendance: [], myBills: [] });

  const roomId = a.roomId._id || a.roomId;
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - 14);
  const sinceStr = since.toISOString().slice(0, 10);

  const [recentAttendance, myBills] = await Promise.all([
    Attendance.find({ userId: req.userId, date: { $gte: sinceStr } })
      .sort({ date: -1 })
      .limit(20)
      .lean(),
    Bill.find({ roomId, 'lines.userId': req.userId }).sort({ createdAt: -1 }).limit(10).lean(),
  ]);

  res.json({
    room: a.roomId,
    recentAttendance,
    myBills,
  });
});

router.get(
  '/attendance',
  query('from').optional().matches(/^\d{4}-\d{2}-\d{2}$/),
  query('to').optional().matches(/^\d{4}-\d{2}-\d{2}$/),
  async (req, res) => {
    const q = { userId: req.userId };
    if (req.query.from) q.date = { ...(q.date || {}), $gte: req.query.from };
    if (req.query.to) q.date = { ...(q.date || {}), $lte: req.query.to };
    const rows = await Attendance.find(q).sort({ date: -1 }).limit(400).lean();
    res.json(rows);
  }
);

router.get('/bills', async (req, res) => {
  const a = await getMyRoom(req.userId);
  if (!a?.roomId) return res.json([]);
  const roomId = a.roomId._id || a.roomId;
  const list = await Bill.find({ roomId, 'lines.userId': req.userId }).sort({ createdAt: -1 }).lean();
  const withShare = list.map((b) => {
    const line = b.lines.find((l) => l.userId.toString() === req.userId.toString());
    return { ...b, myShare: line?.shareAmount, myDays: line?.daysPresent };
  });
  res.json(withShare);
});

router.get('/bills/:billId/pdf', param('billId').isMongoId(), async (req, res) => {
  const bill = await Bill.findById(req.params.billId).populate('roomId').lean();
  if (!bill) return res.status(404).json({ message: 'Bill not found' });
  const line = bill.lines.find((l) => l.userId.toString() === req.userId.toString());
  if (!line) return res.status(403).json({ message: 'Not part of this bill' });

  const roomCode = bill.roomId?.code || '—';
  const buf = await buildBillPdfBuffer({
    roomCode,
    periodStart: bill.periodStart,
    periodEnd: bill.periodEnd,
    totalAmount: bill.totalAmount,
    lines: bill.lines,
    residentName: req.user.name,
    amountDue: line.shareAmount,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="eb-bill-${bill.periodStart}.pdf"`);
  res.send(buf);
});

router.post('/pay/demo', body('billId').isMongoId(), async (req, res) => {
  const err = validationResult(req);
  if (!err.isEmpty()) return res.status(400).json({ errors: err.array() });
  const { billId } = req.body;
  const bill = await Bill.findById(billId).lean();
  if (!bill) return res.status(404).json({ message: 'Bill not found' });
  const line = bill.lines.find((l) => l.userId.toString() === req.userId.toString());
  if (!line) return res.status(403).json({ message: 'Not part of this bill' });

  const amount = line.shareAmount;
  let pay = await Payment.findOne({ billId, userId: req.userId, status: 'paid' });
  if (pay) return res.json({ ok: true, payment: pay, message: 'Already paid' });

  pay = await Payment.create({
    billId,
    userId: req.userId,
    amount,
    status: 'paid',
    method: 'demo',
  });
  res.json({ ok: true, payment: pay });
});

router.post('/pay/stripe/checkout', async (req, res) => {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) return res.status(503).json({ message: 'Stripe is not configured on server' });

  const { billId } = req.body;
  if (!billId) return res.status(400).json({ message: 'billId required' });
  const bill = await Bill.findById(billId).lean();
  if (!bill) return res.status(404).json({ message: 'Bill not found' });
  const line = bill.lines.find((l) => l.userId.toString() === req.userId.toString());
  if (!line) return res.status(403).json({ message: 'Not part of this bill' });

  const existing = await Payment.findOne({ billId, userId: req.userId, status: 'paid' });
  if (existing) return res.json({ ok: true, alreadyPaid: true });

  const stripe = new Stripe(secret);
  const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer_email: req.user.email,
    line_items: [
      {
        price_data: {
          currency: 'inr',
          product_data: { name: `EB bill ${bill.periodStart} – ${bill.periodEnd}` },
          unit_amount: Math.round(line.shareAmount * 100),
        },
        quantity: 1,
      },
    ],
    success_url: `${clientUrl}/resident/payments?success=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${clientUrl}/resident/payments?canceled=1`,
    metadata: { billId: bill._id.toString(), userId: req.userId.toString() },
  });

  await Payment.findOneAndUpdate(
    { billId, userId: req.userId, status: 'pending' },
    {
      billId,
      userId: req.userId,
      amount: line.shareAmount,
      status: 'pending',
      method: 'stripe',
      stripeSessionId: session.id,
    },
    { upsert: true, new: true }
  );

  res.json({ url: session.url });
});

router.post(
  '/pay/stripe/confirm',
  body('sessionId').isString().notEmpty(),
  async (req, res) => {
    const err = validationResult(req);
    if (!err.isEmpty()) return res.status(400).json({ errors: err.array() });
    const secret = process.env.STRIPE_SECRET_KEY;
    if (!secret) return res.status(503).json({ message: 'Stripe is not configured' });
    const stripe = new Stripe(secret);
    const session = await stripe.checkout.sessions.retrieve(req.body.sessionId);
    if (session.payment_status !== 'paid') {
      return res.status(400).json({ message: 'Payment not completed' });
    }
    const billId = session.metadata?.billId;
    const userId = session.metadata?.userId;
    if (!billId || userId !== req.userId.toString()) {
      return res.status(400).json({ message: 'Invalid session' });
    }
    await Payment.findOneAndUpdate(
      { stripeSessionId: session.id },
      {
        status: 'paid',
        stripePaymentIntentId: session.payment_intent?.toString?.() || String(session.payment_intent || ''),
      }
    );
    const pay = await Payment.findOne({ stripeSessionId: session.id }).lean();
    res.json({ ok: true, payment: pay });
  }
);

router.get('/payments', async (req, res) => {
  const list = await Payment.find({ userId: req.userId }).sort({ createdAt: -1 }).limit(50).lean();
  res.json(list);
});

export default router;
