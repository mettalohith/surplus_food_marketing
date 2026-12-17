export const POPULAR_LOCATIONS = [
  { label: 'All Locations', coords: null },
  { label: 'Hyderabad, Telangana', coords: [78.4867, 17.385] },
  { label: 'Bengaluru, Karnataka', coords: [77.5946, 12.9716] },
  { label: 'Chennai, Tamil Nadu', coords: [80.2707, 13.0827] },
  { label: 'Mumbai, Maharashtra', coords: [72.8777, 19.076] },
  { label: 'New Delhi, Delhi NCR', coords: [77.209, 28.6139] },
  { label: 'Pune, Maharashtra', coords: [73.8567, 18.5204] },
  { label: 'Kolkata, West Bengal', coords: [88.3639, 22.5726] },
  { label: 'Visakhapatnam, AP', coords: [83.2185, 17.6868] },
  { label: 'Vijayawada, AP', coords: [80.648, 16.5062] },
  { label: 'Guntur, AP', coords: [80.4365, 16.3067] },
  { label: 'Tirupati, AP', coords: [79.4192, 13.6288] },
  { label: 'Kochi, Kerala', coords: [76.2673, 9.9312] },
  { label: 'Ahmedabad, Gujarat', coords: [72.5714, 23.0225] },
  { label: 'Jaipur, Rajasthan', coords: [75.7873, 26.9124] },
];

export const VIJAYAWADA_LOCATIONS = POPULAR_LOCATIONS;

export const FALLBACK_FOOD_IMAGE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" viewBox="0 0 600 360">
      <rect width="600" height="360" fill="#EBF3EB"/>
      <circle cx="300" cy="160" r="64" fill="#E6F6EA" stroke="#16834A" stroke-width="4"/>
      <path d="M275 162c0-22 18-40 42-40 4 24-12 48-34 52 10 8 24 12 37 12" fill="none" stroke="#16834A" stroke-width="5" stroke-linecap="round"/>
      <text x="300" y="262" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="20" font-weight="600" fill="#00391C">SurplusGuard Fresh Meal</text>
    </svg>`
  );

export const formatCurrency = (amount) => {
  const num = Number(amount || 0);
  return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

export const formatDiscountPercent = (original, discounted) => {
  if (!original || original <= 0 || discounted >= original) return 0;
  return Math.round(((original - discounted) / original) * 100);
};

export const DISPLAY_TIMEZONE = 'Asia/Kolkata';

const getDateKeyInZone = (date, timeZone = DISPLAY_TIMEZONE) => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
};

export const formatTime = (isoDate, timeZone = DISPLAY_TIMEZONE) => {
  if (!isoDate) return 'N/A';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return 'N/A';
  return d.toLocaleTimeString('en-IN', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

export const formatDateTime = (isoDate, timeZone = DISPLAY_TIMEZONE) => {
  if (!isoDate) return 'N/A';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return 'N/A';

  const now = new Date();
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const dateKey = getDateKeyInZone(d, timeZone);

  if (dateKey === getDateKeyInZone(now, timeZone)) {
    return `Today, ${formatTime(d, timeZone)}`;
  }
  if (dateKey === getDateKeyInZone(yesterday, timeZone)) {
    return `Yesterday, ${formatTime(d, timeZone)}`;
  }

  const datePart = d.toLocaleDateString('en-GB', {
    timeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  return `${datePart}, ${formatTime(d, timeZone)}`;
};

export const formatTimeAgo = (isoDate) => {
  if (!isoDate) return '';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? '' : 's'} ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  return `${diffDays} days ago`;
};

export const formatRemainingCountdown = (targetIso, nowMs = Date.now()) => {
  if (!targetIso) return '';
  const targetMs = new Date(targetIso).getTime();
  if (Number.isNaN(targetMs)) return '';
  const diffMs = targetMs - nowMs;
  if (diffMs <= 0) return 'Expired';
  const totalMinutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    return `${days}d ${hours % 24}h left`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m left`;
  }
  return `${Math.max(1, minutes)}m left`;
};

export const getListingTemporalState = (listing = {}, nowMs = Date.now()) => {
  const preparedAt = listing.preparedAt || listing.preparationDateTime;
  const listedAt = listing.listedAt || listing.publishedAt || listing.createdAt;
  const availableFrom = listing.availableFrom || listing.pickupStartTime;
  const pickupDeadline = listing.expiresAt || listing.pickupDeadline;
  const bestBefore = listing.bestBefore || pickupDeadline;

  const deadlineMs = pickupDeadline ? new Date(pickupDeadline).getTime() : null;
  const availMs = availableFrom ? new Date(availableFrom).getTime() : null;

  const isExpired =
    listing.status === 'expired' ||
    (deadlineMs !== null && !Number.isNaN(deadlineMs) && deadlineMs <= nowMs);
  const isAvailableSoon =
    !isExpired && availMs !== null && !Number.isNaN(availMs) && availMs > nowMs;
  const isExpiringSoon =
    !isExpired &&
    !isAvailableSoon &&
    deadlineMs !== null &&
    !Number.isNaN(deadlineMs) &&
    deadlineMs - nowMs <= 60 * 60 * 1000;

  let statusKey = 'available';
  let label = 'Available';
  if (isExpired) {
    statusKey = 'expired';
    label = 'Expired';
  } else if (isAvailableSoon) {
    statusKey = 'available_soon';
    label = 'Available Soon';
  } else if (isExpiringSoon) {
    statusKey = 'expiring_soon';
    label = 'Expiring Soon';
  }

  const countdownText = isExpired
    ? 'Expired'
    : isAvailableSoon
    ? `Opens in ${formatRemainingCountdown(availableFrom, nowMs).replace(' left', '')}`
    : formatRemainingCountdown(pickupDeadline, nowMs);

  return {
    statusKey,
    label,
    isExpired,
    isAvailableSoon,
    isExpiringSoon,
    countdownText,
    preparedAt,
    listedAt,
    availableFrom,
    pickupDeadline,
    bestBefore,
  };
};

export const getInitials = (name = 'SG') => {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'SG';
};

/**
 * Compute approximate distance in km between two [lng, lat] coordinate pairs.
 */
export const calculateDistanceKm = (coordsA, coordsB) => {
  if (!Array.isArray(coordsA) || !Array.isArray(coordsB)) return null;
  const [lng1, lat1] = coordsA;
  const [lng2, lat2] = coordsB;
  if ([lng1, lat1, lng2, lat2].some((v) => typeof v !== 'number')) return null;

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(1));
};

export const toLocalDateTimeInputValue = (date = new Date()) => {
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
};
