import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    billId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bill', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'inr' },
    status: { type: String, enum: ['pending', 'paid', 'failed'], default: 'pending' },
    method: { type: String, enum: ['stripe', 'demo'], default: 'demo' },
    stripeSessionId: { type: String, default: '' },
    stripePaymentIntentId: { type: String, default: '' },
  },
  { timestamps: true }
);

paymentSchema.index({ billId: 1, userId: 1 });

export const Payment = mongoose.model('Payment', paymentSchema);
