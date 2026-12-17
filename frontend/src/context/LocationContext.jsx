import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import locationService from '../services/locationService';
import { POPULAR_LOCATIONS } from '../utils/formatters';

const STORAGE_KEY = 'surplusguard_active_location_v1';

const DEFAULT_LOCATION = {
  mode: 'all', // 'all' | 'live' | 'search' | 'preset'
  label: 'All Locations',
  coords: null, // [lng, lat] or null when showing all locations
  provider: 'all',
};

const loadInitialLocation = () => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.label) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LOCATION;
};

const LocationContext = createContext(null);

export const LocationProvider = ({ children }) => {
  const [location, setLocationState] = useState(loadInitialLocation);
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState('');

  const persistLocation = useCallback((next) => {
    setLocationState(next);
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const detectLiveLocation = useCallback(async () => {
    setIsLocating(true);
    setLocationError('');
    try {
      const detected = await locationService.detectRealTimeLocation();
      const next = {
        mode: 'live',
        label: detected.label || 'Live Location',
        coords: detected.coords,
        provider: detected.provider || detected.source || 'gps',
      };
      persistLocation(next);
      return next;
    } catch (err) {
      setLocationError(err?.message || 'Could not detect current location.');
      return null;
    } finally {
      setIsLocating(false);
    }
  }, [persistLocation]);

  const selectCustomLocation = useCallback(
    ({ label, coords, provider = 'openstreetmap_nominatim', mode = 'search' }) => {
      setLocationError('');
      persistLocation({ mode, label, coords, provider });
    },
    [persistLocation]
  );

  const selectPresetLocation = useCallback(
    (idx) => {
      setLocationError('');
      if (idx <= 0) {
        persistLocation(DEFAULT_LOCATION);
        return;
      }
      const preset = POPULAR_LOCATIONS[idx];
      if (preset && Array.isArray(preset.coords)) {
        persistLocation({
          mode: 'preset',
          label: preset.label,
          coords: preset.coords,
          provider: 'preset',
        });
      } else {
        persistLocation(DEFAULT_LOCATION);
      }
    },
    [persistLocation]
  );

  const clearToAllLocations = useCallback(() => {
    setLocationError('');
    persistLocation(DEFAULT_LOCATION);
  }, [persistLocation]);

  const value = useMemo(
    () => ({
      location,
      currentCoords: location.coords,
      isFilteredByLocation: location.mode !== 'all' && Array.isArray(location.coords),
      isLocating,
      locationError,
      detectLiveLocation,
      selectCustomLocation,
      selectPresetLocation,
      clearToAllLocations,
    }),
    [
      location,
      isLocating,
      locationError,
      detectLiveLocation,
      selectCustomLocation,
      selectPresetLocation,
      clearToAllLocations,
    ]
  );

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
};

export const useLocationContext = () => {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error('useLocationContext must be used inside LocationProvider');
  return ctx;
};
