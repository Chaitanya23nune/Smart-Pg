function normalizeSlabs(slabs) {
  if (!Array.isArray(slabs)) return [];
  return slabs
    .map((s) => ({
      uptoUnits: s?.uptoUnits == null || s?.uptoUnits === '' ? null : Number(s.uptoUnits),
      ratePerUnit: Number(s?.ratePerUnit),
    }))
    .filter((s) => Number.isFinite(s.ratePerUnit) && s.ratePerUnit >= 0)
    .sort((a, b) => {
      if (a.uptoUnits == null) return 1;
      if (b.uptoUnits == null) return -1;
      return a.uptoUnits - b.uptoUnits;
    });
}

export function calculateTieredTariffAmount(totalUnits, rawSlabs) {
  const units = Math.max(0, Number(totalUnits) || 0);
  const slabs = normalizeSlabs(rawSlabs);
  if (units <= 0 || slabs.length === 0) return { totalAmount: 0, breakdown: [] };

  let remaining = units;
  let prevLimit = 0;
  let totalAmount = 0;
  const breakdown = [];

  for (const slab of slabs) {
    if (remaining <= 0) break;
    const upperLimit = slab.uptoUnits;
    const tierCapacity = upperLimit == null ? remaining : Math.max(0, upperLimit - prevLimit);
    const usedUnits = Math.min(remaining, tierCapacity);
    const amount = Math.round(usedUnits * slab.ratePerUnit * 100) / 100;
    breakdown.push({
      fromUnit: prevLimit + 1,
      toUnit: upperLimit == null ? prevLimit + usedUnits : Math.min(upperLimit, prevLimit + usedUnits),
      usedUnits,
      ratePerUnit: slab.ratePerUnit,
      amount,
    });
    totalAmount += amount;
    remaining -= usedUnits;
    if (upperLimit != null) prevLimit = upperLimit;
  }

  totalAmount = Math.round(totalAmount * 100) / 100;
  return { totalAmount, breakdown };
}

