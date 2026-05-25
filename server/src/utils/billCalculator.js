import { Attendance } from '../models/Attendance.js';
import { ResidentAssignment } from '../models/ResidentAssignment.js';
import { User } from '../models/User.js';

function parseYmd(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function enumerateDates(startStr, endStr) {
  const out = [];
  let cur = parseYmd(startStr);
  const end = parseYmd(endStr);
  const ms = 86400000;
  while (cur <= end) {
    const y = cur.getUTCFullYear();
    const mo = String(cur.getUTCMonth() + 1).padStart(2, '0');
    const d = String(cur.getUTCDate()).padStart(2, '0');
    out.push(`${y}-${mo}-${d}`);
    cur = new Date(cur.getTime() + ms);
  }
  return out;
}

export async function computeAttendanceShares({ roomId, periodStart, periodEnd, totalAmount }) {
  const assignments = await ResidentAssignment.find({ roomId, isCurrent: true }).lean();
  const userIds = assignments.map((a) => a.userId.toString());
  if (userIds.length === 0) {
    return { lines: [], totalPersonDays: 0, usedDefaultFullAttendance: true };
  }

  const users = await User.find({ _id: { $in: userIds }, role: 'resident', isActive: true }).lean();
  const activeIds = users.map((u) => u._id.toString());

  const dates = enumerateDates(periodStart, periodEnd);
  const att = await Attendance.find({
    roomId,
    date: { $gte: periodStart, $lte: periodEnd },
  }).lean();

  const roomHasAttendance = att.length > 0;
  const byUserDate = new Map();
  for (const row of att) {
    byUserDate.set(`${row.userId}-${row.date}`, row.present);
  }

  const counts = {};
  for (const uid of activeIds) counts[uid] = 0;

  for (const uid of activeIds) {
    for (const date of dates) {
      const key = `${uid}-${date}`;
      if (!roomHasAttendance) {
        counts[uid] += 1;
        continue;
      }
      if (byUserDate.has(key) && byUserDate.get(key)) counts[uid] += 1;
    }
  }

  const totalPersonDays = Object.values(counts).reduce((a, b) => a + b, 0);
  const usedDefaultFullAttendance = !roomHasAttendance;

  const lines = [];
  if (totalPersonDays <= 0) {
    const n = activeIds.length || 1;
    const each = Math.round((totalAmount / n) * 100) / 100;
    for (const u of users) {
      lines.push({
        userId: u._id,
        name: u.name,
        daysPresent: 0,
        shareAmount: each,
      });
    }
    return { lines, totalPersonDays: 0, usedDefaultFullAttendance };
  }

  for (const u of users) {
    const uid = u._id.toString();
    const share = (totalAmount * counts[uid]) / totalPersonDays;
    lines.push({
      userId: u._id,
      name: u.name,
      daysPresent: counts[uid],
      shareAmount: Math.round(share * 100) / 100,
    });
  }

  const sumShares = lines.reduce((s, l) => s + l.shareAmount, 0);
  const drift = Math.round((totalAmount - sumShares) * 100) / 100;
  if (lines.length && Math.abs(drift) >= 0.01) {
    lines[lines.length - 1].shareAmount =
      Math.round((lines[lines.length - 1].shareAmount + drift) * 100) / 100;
  }

  return { lines, totalPersonDays, usedDefaultFullAttendance };
}
