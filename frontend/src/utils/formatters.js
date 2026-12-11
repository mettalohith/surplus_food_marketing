export const VIJAYAWADA_LOCATIONS = [
  { label: 'All Vijayawada', coords: [80.648, 16.5062] },
  { label: 'Benz Circle, Vijayawada', coords: [80.6518, 16.4998] },
  { label: 'MG Road, Vijayawada', coords: [80.642, 16.5065] },
  { label: 'Patamata, Vijayawada', coords: [80.6645, 16.4945] },
  { label: 'Governorpet, Vijayawada', coords: [80.6299, 16.5131] },
  { label: 'Labbipet, Vijayawada', coords: [80.647, 16.504] },
];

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

export const formatTime = (isoDate) => {
  if (!isoDate) return 'N/A';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return 'N/A';
  return d.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
};

export const formatDateTime = (isoDate) => {
  if (!isoDate) return 'N/A';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return 'N/A';
  const now = new Date();
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();

  if (isToday) {
    return `Today, ${formatTime(d)}`;
  }
  return `${d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })} • ${formatTime(d)}`;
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
