import mongoose from 'mongoose';

const tariffSlabSchema = new mongoose.Schema(
  {
    uptoUnits: { type: Number, default: null },
    ratePerUnit: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const roomSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true },
    name: { type: String, default: '' },
    floor: { type: String, default: '' },
    capacity: { type: Number, default: 4, min: 1 },
    monthlyEbAmount: { type: Number, default: 0, min: 0 },
    defaultMonthlyUnits: { type: Number, default: 0, min: 0 },
    tariffSlabs: {
      type: [tariffSlabSchema],
      default: [
        { uptoUnits: 100, ratePerUnit: 5 },
        { uptoUnits: 200, ratePerUnit: 7 },
        { uptoUnits: null, ratePerUnit: 9 },
      ],
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Room = mongoose.model('Room', roomSchema);
