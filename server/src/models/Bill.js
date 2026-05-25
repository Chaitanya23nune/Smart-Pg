import mongoose from 'mongoose';

const lineSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: String,
    daysPresent: { type: Number, required: true },
    shareAmount: { type: Number, required: true },
  },
  { _id: false }
);

const billSchema = new mongoose.Schema(
  {
    roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
    periodStart: { type: String, required: true },
    periodEnd: { type: String, required: true },
    totalAmount: { type: Number, required: true },
    totalUnits: { type: Number, default: 0 },
    amountSource: { type: String, enum: ['manual', 'room-default', 'tiered-tariff'], default: 'manual' },
    tariffBreakdown: { type: [mongoose.Schema.Types.Mixed], default: [] },
    lines: [lineSchema],
    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ['draft', 'final'], default: 'final' },
  },
  { timestamps: true }
);

billSchema.index({ roomId: 1, periodStart: 1, periodEnd: 1 });

export const Bill = mongoose.model('Bill', billSchema);
