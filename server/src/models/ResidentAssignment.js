import mongoose from 'mongoose';

const residentAssignmentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
    isCurrent: { type: Boolean, default: true },
  },
  { timestamps: true }
);

residentAssignmentSchema.index({ userId: 1, isCurrent: 1 });
residentAssignmentSchema.index({ roomId: 1, isCurrent: 1 });

export const ResidentAssignment = mongoose.model('ResidentAssignment', residentAssignmentSchema);
