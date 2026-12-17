import { AppError, asyncHandler, sendSuccess } from '../utils/apiResponse.js';

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';
const OSRM_BASE = 'https://router.project-osrm.org';
const GEO_HEADERS = {
  'User-Agent': 'SurplusGuardMarketplace/1.0 (https://github.com/mettalohith/surplus_food_marketing)',
  Accept: 'application/json',
};

const haversineKm = (lng1, lat1, lng2, lat2) => {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 6371 * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
};

const formatNominatimLabel = (item) => {
  const addr = item?.address || {};
  const locality =
    addr.suburb ||
    addr.neighbourhood ||
    addr.quarter ||
    addr.village ||
    addr.town ||
    addr.city_district ||
    '';
  const city = addr.city || addr.town || addr.state_district || addr.county || addr.state || '';
  if (locality && city && locality !== city) return `${locality}, ${city}`;
  if (city) return city;
  return (item?.display_name || '').split(',').slice(0, 2).join(', ').trim() || 'Detected Location';
};

/**
 * GET /api/locations/search?q=...
 * Free location search powered by OpenStreetMap Nominatim (no API key required).
 */
export const searchLocations = asyncHandler(async (req, res) => {
  const query = String(req.query.q || '').trim();
  if (query.length < 2) {
    throw new AppError('Provide at least 2 characters to search locations.', 400);
  }

  const fetchNominatim = async (countryFilter) => {
    const params = new URLSearchParams({
      q: query,
      format: 'jsonv2',
      addressdetails: '1',
      limit: '6',
      ...(countryFilter ? { countrycodes: countryFilter } : {}),
    });
    const response = await fetch(`${NOMINATIM_BASE}/search?${params.toString()}`, {
      headers: GEO_HEADERS,
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) return [];
    return response.json();
  };

  let rawResults = [];
  try {
    rawResults = await fetchNominatim('in');
    if (!Array.isArray(rawResults) || rawResults.length === 0) {
      rawResults = await fetchNominatim(null);
    }
  } catch {
    rawResults = [];
  }

  const places = (Array.isArray(rawResults) ? rawResults : []).map((item) => ({
    label: formatNominatimLabel(item),
    displayName: item.display_name,
    coords: [Number(item.lon), Number(item.lat)],
    provider: 'openstreetmap_nominatim',
  }));

  return sendSuccess(res, 200, 'Locations retrieved successfully', { places });
});

/**
 * GET /api/locations/reverse?lat=...&lng=...
 * Free reverse geocoding via OpenStreetMap Nominatim + BigDataCloud fallback.
 */
export const reverseGeocodeLocation = asyncHandler(async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new AppError('Valid lat and lng query parameters are required.', 400);
  }

  try {
    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lng),
      format: 'jsonv2',
      addressdetails: '1',
    });
    const r = await fetch(`${NOMINATIM_BASE}/reverse?${params.toString()}`, {
      headers: GEO_HEADERS,
      signal: AbortSignal.timeout(6000),
    });
    if (r.ok) {
      const data = await r.json();
      if (data && !data.error) {
        return sendSuccess(res, 200, 'Location resolved', {
          label: formatNominatimLabel(data),
          displayName: data.display_name,
          coords: [lng, lat],
          provider: 'openstreetmap_nominatim',
        });
      }
    }
  } catch {
    // Fall through to BigDataCloud free reverse geocoding fallback
  }

  try {
    const fallbackRes = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (fallbackRes.ok) {
      const d = await fallbackRes.json();
      const parts = [d.locality || d.city, d.principalSubdivision].filter(Boolean);
      return sendSuccess(res, 200, 'Location resolved', {
        label: parts.join(', ') || 'Current GPS Location',
        displayName: [d.locality, d.city, d.principalSubdivision, d.countryName].filter(Boolean).join(', '),
        coords: [lng, lat],
        provider: 'bigdatacloud_free',
      });
    }
  } catch {
    // Fall back to formatted coordinates
  }

  return sendSuccess(res, 200, 'Coordinates resolved', {
    label: `GPS (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
    displayName: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    coords: [lng, lat],
    provider: 'coordinates',
  });
});

/**
 * GET /api/locations/route?fromLng=...&fromLat=...&toLng=...&toLat=...
 * Free driving distance & ETA using OSRM (with Haversine fallback).
 */
export const getRouteEta = asyncHandler(async (req, res) => {
  const fromLng = Number(req.query.fromLng);
  const fromLat = Number(req.query.fromLat);
  const toLng = Number(req.query.toLng);
  const toLat = Number(req.query.toLat);

  if ([fromLng, fromLat, toLng, toLat].some((v) => Number.isNaN(v))) {
    throw new AppError('fromLng, fromLat, toLng, and toLat are required numeric parameters.', 400);
  }

  try {
    const url = `${OSRM_BASE}/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=false`;
    const r = await fetch(url, { headers: GEO_HEADERS, signal: AbortSignal.timeout(6000) });
    if (r.ok) {
      const d = await r.json();
      const route = d?.routes?.[0];
      if (route) {
        return sendSuccess(res, 200, 'Route estimate calculated', {
          distanceKm: Number((route.distance / 1000).toFixed(1)),
          durationMinutes: Math.max(1, Math.round(route.duration / 60)),
          provider: 'osrm_free',
        });
      }
    }
  } catch {
    // Fall back to Haversine calculation
  }

  const straightKm = haversineKm(fromLng, fromLat, toLng, toLat);
  const estimatedMinutes = Math.max(2, Math.round((straightKm / 22) * 60));
  return sendSuccess(res, 200, 'Estimated distance calculated', {
    distanceKm: Number(straightKm.toFixed(1)),
    durationMinutes: estimatedMinutes,
    provider: 'haversine_estimate',
  });
});

/**
 * GET /api/locations/ip
 * Free approximate IP geolocation fallback when browser GPS is unavailable/denied.
 */
export const detectIpLocation = asyncHandler(async (req, res) => {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const isLocal = !forwarded || forwarded === '127.0.0.1' || forwarded === '::1' || forwarded.startsWith('::ffff:127.');
  const targetUrl = isLocal
    ? 'https://get.geojs.io/v1/ip/geo.json'
    : `https://get.geojs.io/v1/ip/geo/${encodeURIComponent(forwarded)}.json`;

  try {
    const r = await fetch(targetUrl, { signal: AbortSignal.timeout(5000) });
    if (r.ok) {
      const d = await r.json();
      const lat = Number(d.latitude);
      const lng = Number(d.longitude);
      if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
        const label = [d.city, d.region].filter(Boolean).join(', ') || d.country || 'Detected City';
        return sendSuccess(res, 200, 'IP location detected', {
          label,
          displayName: [d.city, d.region, d.country].filter(Boolean).join(', '),
          coords: [lng, lat],
          provider: 'geojs_free_ip',
        });
      }
    }
  } catch {
    // Return graceful fallback below
  }

  return sendSuccess(res, 200, 'Default location returned', {
    label: 'Vijayawada, Andhra Pradesh',
    displayName: 'Vijayawada, Andhra Pradesh, India',
    coords: [80.648, 16.5062],
    provider: 'default_fallback',
  });
});
