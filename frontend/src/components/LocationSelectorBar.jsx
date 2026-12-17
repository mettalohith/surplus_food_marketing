import { useEffect, useRef, useState } from 'react';
import { useLocationContext } from '../context/LocationContext';
import locationService from '../services/locationService';
import { POPULAR_LOCATIONS } from '../utils/formatters';

export const LocationSelectorBar = ({ compact = false }) => {
  const {
    location,
    isLocating,
    locationError,
    detectLiveLocation,
    selectCustomLocation,
    selectPresetLocation,
    clearToAllLocations,
  } = useLocationContext();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searchedOnce, setSearchedOnce] = useState(false);
  const [searching, setSearching] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    const onOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true);
    setSearchedOnce(false);
    try {
      const places = await locationService.searchPlaces(query.trim());
      setResults(places);
      setSearchedOnce(true);
    } catch {
      setResults([]);
      setSearchedOnce(true);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className={`flex items-center gap-1.5 rounded bg-surface-container-low border border-outline-variant text-body-sm text-on-surface hover:border-primary transition-colors ${
            compact ? 'px-2.5 py-1.5' : 'w-full px-gutter-sm py-2 justify-between'
          }`}
          title="Change or detect real-time location"
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <span className="material-symbols-outlined text-primary text-title-md shrink-0" aria-hidden="true">
              {location.mode === 'live' ? 'my_location' : 'location_on'}
            </span>
            <span className="truncate max-w-[160px] font-medium">{location.label}</span>
          </span>
          <span className="material-symbols-outlined text-on-surface-variant text-base shrink-0" aria-hidden="true">
            expand_more
          </span>
        </button>

        <button
          type="button"
          onClick={detectLiveLocation}
          disabled={isLocating}
          title="Detect my live GPS location"
          className="px-2 py-1.5 rounded bg-primary-container/30 text-primary hover:bg-primary hover:text-on-primary transition-colors text-label-sm font-label flex items-center gap-1 shrink-0 disabled:opacity-60"
        >
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            {isLocating ? 'hourglass_top' : 'my_location'}
          </span>
          {!compact && <span>{isLocating ? 'Locating...' : 'GPS'}</span>}
        </button>
      </div>

      {open && (
        <div className="absolute left-0 mt-2 w-80 max-w-[90vw] bg-surface border border-outline-variant rounded-lg shadow-xl p-gutter-sm z-50 flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={async () => {
                const res = await detectLiveLocation();
                if (res) setOpen(false);
              }}
              disabled={isLocating}
              className="flex-1 inline-flex items-center justify-center gap-1.5 bg-primary text-on-primary px-3 py-2 rounded font-label text-label-md hover:bg-on-primary-container disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-base" aria-hidden="true">
                my_location
              </span>
              <span>{isLocating ? 'Detecting GPS...' : 'Use Real-Time Location'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                clearToAllLocations();
                setOpen(false);
              }}
              className="px-3 py-2 rounded border border-outline-variant text-label-md font-label text-on-surface hover:bg-surface-container"
            >
              All
            </button>
          </div>

          {locationError && (
            <p className="text-label-sm text-error bg-error-container/30 px-2 py-1 rounded">
              {locationError}
            </p>
          )}

          <form onSubmit={handleSearch} className="flex gap-1.5">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search city or area (OpenStreetMap)..."
              className="flex-1 rounded border border-outline-variant px-2.5 py-1.5 text-body-sm focus:border-primary focus:ring-primary"
            />
            <button
              type="submit"
              disabled={searching}
              className="px-3 py-1.5 rounded bg-surface-container text-label-md font-label hover:bg-outline-variant/40"
            >
              {searching ? '...' : 'Go'}
            </button>
          </form>

          {results.length > 0 ? (
            <div className="border-t border-outline-variant pt-1.5 flex flex-col gap-1 max-h-40 overflow-y-auto">
              <span className="text-label-sm text-on-surface-variant font-label">
                Live Search Results
              </span>
              {results.map((place, idx) => (
                <button
                  key={`${place.label}-${idx}`}
                  type="button"
                  onClick={() => {
                    selectCustomLocation({
                      label: place.label,
                      coords: place.coords,
                      provider: place.provider,
                    });
                    setOpen(false);
                  }}
                  className="text-left px-2 py-1.5 rounded hover:bg-surface-container text-body-sm text-on-surface"
                >
                  <span className="font-medium block truncate">{place.label}</span>
                  <span className="text-label-sm text-on-surface-variant block truncate">
                    {place.displayName}
                  </span>
                </button>
              ))}
            </div>
          ) : searchedOnce ? (
            <p className="text-label-sm text-on-surface-variant border-t border-outline-variant pt-1.5">
              No matching places found for &ldquo;{query}&rdquo;. Try a broader city or area name.
            </p>
          ) : null}

          <div className="border-t border-outline-variant pt-1.5 flex flex-col gap-1">
            <span className="text-label-sm text-on-surface-variant font-label">
              All Cities &amp; Quick Areas
            </span>
            <div className="flex flex-wrap gap-1 max-h-36 overflow-y-auto">
              {POPULAR_LOCATIONS.map((loc, idx) => (
                <button
                  key={loc.label}
                  type="button"
                  onClick={() => {
                    selectPresetLocation(idx);
                    setOpen(false);
                  }}
                  className={`px-2 py-1 rounded text-label-sm ${
                    location.label === loc.label
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container-low hover:bg-surface-container text-on-surface'
                  }`}
                >
                  {loc.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LocationSelectorBar;
