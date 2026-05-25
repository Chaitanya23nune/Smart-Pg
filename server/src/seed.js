import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User } from './models/User.js';
import { Room } from './models/Room.js';
import { ResidentAssignment } from './models/ResidentAssignment.js';

const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/smart_eb_pg';

async function run() {
  await mongoose.connect(uri);
  console.log('Connected');

  const passwordHash = await bcrypt.hash('password123', 10);

  await User.findOneAndUpdate(
    { email: 'admin@pg.local' },
    {
      $setOnInsert: {
        passwordHash,
        name: 'Super Admin',
        role: 'admin',
        phone: '',
        isActive: true,
      },
    },
    { upsert: true, new: true }
  );
  console.log('Admin: admin@pg.local / password123');

  await User.findOneAndUpdate(
    { email: 'manager@pg.local' },
    {
      $setOnInsert: {
        passwordHash,
        name: 'Floor Manager',
        role: 'manager',
        phone: '',
        isActive: true,
      },
    },
    { upsert: true, new: true }
  );
  console.log('Manager: manager@pg.local / password123');

  let room = await Room.findOne({ code: '101' });
  if (!room) {
    room = await Room.create({
      code: '101',
      name: 'First floor corner',
      floor: '1',
      capacity: 3,
      monthlyEbAmount: 4500,
      defaultMonthlyUnits: 550,
      tariffSlabs: [
        { uptoUnits: 100, ratePerUnit: 5 },
        { uptoUnits: 300, ratePerUnit: 7 },
        { uptoUnits: null, ratePerUnit: 9 },
      ],
    });
  }
  console.log('Room:', room.code);

  const resident = await User.findOneAndUpdate(
    { email: 'resident@pg.local' },
    {
      $setOnInsert: {
        passwordHash,
        name: 'Demo Resident',
        role: 'resident',
        phone: '',
        isActive: true,
      },
    },
    { upsert: true, new: true }
  );
  await ResidentAssignment.updateMany({ userId: resident._id, isCurrent: true }, { isCurrent: false });
  await ResidentAssignment.findOneAndUpdate(
    { userId: resident._id, roomId: room._id },
    { userId: resident._id, roomId: room._id, isCurrent: true },
    { upsert: true, new: true }
  );
  console.log('Resident: resident@pg.local / password123 → room', room.code);

  await mongoose.disconnect();
  console.log('Done.');
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
