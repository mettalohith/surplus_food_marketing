import api from './api';

export const getBrowserCoordinates = () =>
  new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocation is not supported by your browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          coords: [Number(pos.coords.longitude.toFixed(6)), Number(pos.coords.latitude.toFixed(6))],
          accuracy: pos.coords.accuracy,
        });
      },
      (err) => {
        reject(new Error(err?.message || 'Unable to retrieve browser GPS location.'));
      },
      {
        enableHighAccuracy: true,
        timeout: 9000,
        maximumAge: 60000,
      }
    );
  });

export const reverseGeocode = async (lng, lat) => {
  try {
    const res = await api.get('/locations/reverse', { params: { lng, lat } });
    if (res.data?.data?.label) return res.data.data;
  } catch {
    // Fall back to direct free CORS-friendly reverse geocoding
  }

  const r = await fetch(
    `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`
  );
  if (r.ok) {
    const d = await r.json();
    const parts = [d.locality || d.city, d.principalSubdivision].filter(Boolean);
    return {
      label: parts.join(', ') || 'Current Location',
      displayName: [d.locality, d.city, d.principalSubdivision, d.countryName].filter(Boolean).join(', '),
      coords: [lng, lat],
      provider: 'bigdatacloud_free',
    };
  }

  return {
    label: `GPS (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
    displayName: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    coords: [lng, lat],
    provider: 'coordinates',
  };
};

export const detectApproximateIpLocation = async () => {
  try {
    const res = await api.get('/locations/ip');
    if (res.data?.data?.coords) return res.data.data;
  } catch {
    // Direct free GeoJS fallback
  }

  const r = await fetch('https://get.geojs.io/v1/ip/geo.json');
  if (r.ok) {
    const d = await r.json();
    const lat = Number(d.latitude);
    const lng = Number(d.longitude);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
      return {
        label: [d.city, d.region].filter(Boolean).join(', ') || 'Detected Area',
        displayName: [d.city, d.region, d.country].filter(Boolean).join(', '),
        coords: [lng, lat],
        provider: 'geojs_free_ip',
      };
    }
  }
  return null;
};

export const detectRealTimeLocation = async () => {
  try {
    const { coords } = await getBrowserCoordinates();
    const resolved = await reverseGeocode(coords[0], coords[1]);
    return { ...resolved, source: 'gps' };
  } catch (gpsErr) {
    const ipLoc = await detectApproximateIpLocation();
    if (ipLoc) {
      return { ...ipLoc, source: 'ip', gpsWarning: gpsErr.message };
    }
    throw gpsErr;
  }
};

export const searchPlaces = async (query) => {
  const clean = String(query || '').trim();
  if (clean.length < 2) return [];
  const res = await api.get('/locations/search', { params: { q: clean } });
  return res.data?.data?.places || [];
};

export const getRouteEstimate = async (fromCoords, toCoords) => {
  if (!Array.isArray(fromCoords) || !Array.isArray(toCoords)) return null;
  try {
    const res = await api.get('/locations/route', {
      params: {
        fromLng: fromCoords[0],
        fromLat: fromCoords[1],
        toLng: toCoords[0],
        toLat: toCoords[1],
      },
    });
    return res.data?.data || null;
  } catch {
    return null;
  }
};

export default {
  getBrowserCoordinates,
  reverseGeocode,
  detectApproximateIpLocation,
  detectRealTimeLocation,
  searchPlaces,
  getRouteEstimate,
};
