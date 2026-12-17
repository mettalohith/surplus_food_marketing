/**
 * Realistic simulated food preparation & pickup schedule generator (Asia/Kolkata).
 * Used ONLY for `isDemo: true` prototype records; never used to fabricate
 * food-safety timestamps for real restaurant submissions.
 */

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const getMealMinutesOfDay = (foodName = '', category = '', seedIdx = 0) => {
  const lower = String(foodName || '').toLowerCase();
  const cat = String(category || '').toLowerCase();
  const stagger = (seedIdx % 4) * 10; // 0, 10, 20, or 30 min variation across kitchens

  if (lower.includes('idli')) return 7 * 60 + 30 + (seedIdx % 3) * 10; // ~7:30 AM
  if (lower.includes('dosa') || lower.includes('pesarattu')) return 8 * 60 + (seedIdx % 3) * 10; // ~8:00 AM
  if (cat === 'breakfast') return 7 * 60 + 45 + stagger;
  if (lower.includes('fried rice')) return 11 * 60 + 15 + (seedIdx % 3) * 10; // ~11:15 AM
  if (lower.includes('biryani')) return 10 * 60 + 30 + stagger; // ~10:30 AM
  if (lower.includes('veg meals') || lower.includes('pulihora') || lower.includes('sambar')) {
    return 12 * 60 + 30 + (seedIdx % 3) * 10; // ~12:30 PM
  }
  if (lower.includes('samosa') || cat === 'snacks') return 16 * 60 + (seedIdx % 3) * 10; // ~4:00 PM
  if (cat === 'bakery' || cat === 'desserts') return 9 * 60 + 30 + stagger;
  return 12 * 60 + stagger;
};

/**
 * Compute consistent UTC Date fields anchored to Asia/Kolkata meal times.
 * Enforces: preparedAt <= now, preparedAt <= listedAt <= now,
 * availableFrom >= preparedAt, and pickupDeadline > availableFrom.
 */
export const buildDemoFoodSchedule = ({
  foodName = '',
  category = 'meals',
  index = 0,
  isExpiredSample = false,
  now = new Date(),
} = {}) => {
  const nowMs = now.getTime();
  const istNow = new Date(nowMs + IST_OFFSET_MS);
  const istYear = istNow.getUTCFullYear();
  const istMonth = istNow.getUTCMonth();
  const istDate = istNow.getUTCDate();

  const targetMinutes = getMealMinutesOfDay(foodName, category, index);
  const hours = Math.floor(targetMinutes / 60);
  const mins = targetMinutes % 60;

  // Midnight IST in UTC epoch
  const istMidnightUtcMs = Date.UTC(istYear, istMonth, istDate) - IST_OFFSET_MS;
  let prepMs = istMidnightUtcMs + hours * 3600000 + mins * 60000;

  // Guarantee zero impossible future preparation timestamps
  if (prepMs > nowMs - 25 * 60 * 1000) {
    prepMs -= 24 * 3600000; // yesterday's meal cycle in IST
  }

  if (isExpiredSample) {
    const expiredPrepMs = istMidnightUtcMs - 24 * 3600000 + hours * 3600000 + mins * 60000;
    const expiredListedMs = expiredPrepMs + 30 * 60 * 1000;
    const expiredAvailMs = expiredListedMs + 15 * 60 * 1000;
    const expiredDeadlineMs = Math.min(nowMs - (1 + (index % 3)) * 3600000, expiredAvailMs + 4 * 3600000);
    const expiredBestBeforeMs = expiredDeadlineMs + 60 * 60 * 1000;

    return {
      preparedAt: new Date(expiredPrepMs),
      preparationDateTime: new Date(expiredPrepMs),
      listedAt: new Date(expiredListedMs),
      publishedAt: new Date(expiredListedMs),
      availableFrom: new Date(expiredAvailMs),
      pickupStartTime: new Date(expiredAvailMs),
      pickupDeadline: new Date(expiredDeadlineMs),
      expiresAt: new Date(expiredDeadlineMs),
      bestBefore: new Date(expiredBestBeforeMs),
      lastUpdatedAt: new Date(expiredListedMs),
      isExpiredSample: true,
    };
  }

  const listOffsetMs = (15 + (index % 4) * 10) * 60 * 1000; // 15-45 min after prep
  const listedMs = Math.min(nowMs - 5 * 60 * 1000, prepMs + listOffsetMs);

  let availableFromMs = Math.max(prepMs, listedMs);
  let pickupDeadlineMs;

  if (index % 11 === 1) {
    // Available Soon batch
    availableFromMs = nowMs + (15 + (index % 3) * 10) * 60 * 1000;
    pickupDeadlineMs = availableFromMs + (4 + (index % 4)) * 3600000;
  } else if (index % 11 === 2) {
    // Expiring Soon batch (< 60 min remaining)
    pickupDeadlineMs = nowMs + (28 + (index % 3) * 12) * 60 * 1000;
  } else {
    // Immediately Available batch (3h - 9h window remaining)
    pickupDeadlineMs = nowMs + (3 + (index % 7)) * 3600000;
  }

  if (pickupDeadlineMs <= availableFromMs) {
    pickupDeadlineMs = availableFromMs + 2 * 3600000;
  }

  const bestBeforeMs = pickupDeadlineMs + (1 + (index % 2)) * 3600000;

  return {
    preparedAt: new Date(prepMs),
    preparationDateTime: new Date(prepMs),
    listedAt: new Date(listedMs),
    publishedAt: new Date(listedMs),
    availableFrom: new Date(availableFromMs),
    pickupStartTime: new Date(availableFromMs),
    pickupDeadline: new Date(pickupDeadlineMs),
    expiresAt: new Date(pickupDeadlineMs),
    bestBefore: new Date(bestBeforeMs),
    lastUpdatedAt: new Date(listedMs),
    isExpiredSample: false,
  };
};
