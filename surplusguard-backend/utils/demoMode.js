/**
 * Prototype / Demo Verification Mode utilities.
 *
 * When DEMO_MODE=true, restaurants with validly formatted FSSAI numbers
 * (including dummy demonstration numbers) are auto-assigned `demo_verified`
 * and permitted to publish listings, fulfill orders, and manage donations
 * without admin approval or external government verification calls.
 *
 * When DEMO_MODE=false, only administrator-approved `verified` restaurants
 * are permitted; `demo_verified` accounts remain distinct and blocked.
 */

export const isDemoModeEnabled = () =>
  String(process.env.DEMO_MODE || '')
    .trim()
    .toLowerCase() === 'true';

/**
 * Validates FSSAI license format without calling external government APIs.
 * Accepts standard 14-digit FSSAI numbers as well as clean demonstration
 * identifiers (e.g. "DEMO-FSSAI-101" or "12345678901234").
 */
export const isValidFssaiFormat = (licenseNumber) => {
  const normalized = String(licenseNumber || '').trim();
  if (!normalized) return false;
  return /^[A-Za-z0-9][A-Za-z0-9\s\-/]{3,39}$/.test(normalized);
};

export const getAllowedRestaurantStatuses = () =>
  isDemoModeEnabled() ? ['verified', 'demo_verified'] : ['verified'];

export const isRestaurantAllowedInActiveMode = (verificationStatus) =>
  verificationStatus === 'verified' ||
  (isDemoModeEnabled() && verificationStatus === 'demo_verified');

export const getAllowedNgoStatuses = () =>
  isDemoModeEnabled() ? ['verified', 'demo_verified'] : ['verified'];

export const isNgoAllowedInActiveMode = (verificationStatus) =>
  verificationStatus === 'verified' ||
  (isDemoModeEnabled() && verificationStatus === 'demo_verified');
