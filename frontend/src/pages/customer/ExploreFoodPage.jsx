import { useCallback, useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import CustomerLayout from '../../layouts/CustomerLayout';
import FoodCard from '../../components/FoodCard';
import ErrorBanner from '../../components/ErrorBanner';
import EmptyState from '../../components/EmptyState';
import LocationSelectorBar from '../../components/LocationSelectorBar';
import OpenStreetMapPreview from '../../components/OpenStreetMapPreview';
import { CardSkeleton, Drawer, Pagination, Button } from '../../components/ui';
import { useLocationContext } from '../../context/LocationContext';
import foodService from '../../services/foodService';
import { extractErrorMessage } from '../../services/api';
import { calculateDistanceKm, formatCurrency } from '../../utils/formatters';

const CATEGORY_OPTIONS = ['meals', 'biryani', 'breakfast', 'bakery', 'snacks', 'desserts', 'beverages'];

export const ExploreFoodPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { location, currentCoords, isFilteredByLocation, clearToAllLocations } = useLocationContext();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [listingTypeFilter, setListingTypeFilter] = useState(
    ['discounted', 'donation', 'all'].includes(searchParams.get('type'))
      ? searchParams.get('type')
      : 'all'
  );
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [priceRange, setPriceRange] = useState('');
  const [maxDistanceKm, setMaxDistanceKm] = useState('15');
  const [deadlineFilter, setDeadlineFilter] = useState('');
  const [mysteryOnly, setMysteryOnly] = useState(false);
  const [sort, setSort] = useState('newest');
  const [viewMode, setViewMode] = useState('grid');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [page, setPage] = useState(1);

  const [listings, setListings] = useState([]);
  const [usingGlobalFallback, setUsingGlobalFallback] = useState(false);
  const [pagination, setPagination] = useState({ total: 0, page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchListings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        sort,
        page,
        limit: 9,
      };

      if (search.trim()) params.search = search.trim();
      if (selectedCategories.length) params.category = selectedCategories.join(',');
      if (mysteryOnly) params.isMysteryBox = 'true';

      if (listingTypeFilter !== 'donation') {
        if (priceRange === 'under50') {
          params.maxPrice = 50;
        } else if (priceRange === '50to100') {
          params.minPrice = 50;
          params.maxPrice = 100;
        } else if (priceRange === '100to200') {
          params.minPrice = 100;
          params.maxPrice = 200;
        }
      }

      if (isFilteredByLocation && Array.isArray(currentCoords) && maxDistanceKm !== 'all') {
        params.lng = currentCoords[0];
        params.lat = currentCoords[1];
        params.maxDistanceKm = Number(maxDistanceKm) || 15;
      }

      if (deadlineFilter === '2h') {
        params.deadlineBefore = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
      } else if (deadlineFilter === '4h') {
        params.deadlineBefore = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
      } else if (deadlineFilter === 'today') {
        const end = new Date();
        end.setHours(23, 59, 59, 999);
        params.deadlineBefore = end.toISOString();
      }

      const fetchByType = (qParams) =>
        listingTypeFilter === 'discounted'
          ? foodService.getDiscounted(qParams)
          : listingTypeFilter === 'donation'
            ? foodService.getDonations(qParams)
            : foodService.getAll(qParams);

      let res = await fetchByType(params);
      let nextListings = res.data?.listings || [];
      let usedFallback = false;

      if (isFilteredByLocation && maxDistanceKm !== 'all' && nextListings.length === 0 && page === 1) {
        const fallbackParams = { ...params };
        delete fallbackParams.lng;
        delete fallbackParams.lat;
        delete fallbackParams.maxDistanceKm;
        res = await fetchByType(fallbackParams);
        nextListings = res.data?.listings || [];
        usedFallback = nextListings.length > 0;
      }

      setListings(nextListings);
      setUsingGlobalFallback(usedFallback);
      setPagination(res.data?.pagination || { total: 0, page: 1, pages: 1 });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load food listings.'));
    } finally {
      setLoading(false);
    }
  }, [listingTypeFilter, search, selectedCategories, mysteryOnly, priceRange, maxDistanceKm, isFilteredByLocation, currentCoords, deadlineFilter, sort, page]);

  useEffect(() => {
    fetchListings();
  }, [fetchListings]);

  const toggleCategory = (cat) => {
    setPage(1);
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const resetFilters = () => {
    setSearch('');
    setListingTypeFilter('all');
    clearToAllLocations();
    setSelectedCategories([]);
    setPriceRange('');
    setMaxDistanceKm('15');
    setDeadlineFilter('');
    setMysteryOnly(false);
    setSort('newest');
    setPage(1);
    setSearchParams({});
  };

  const renderFilterFields = () => (
    <div className="flex flex-col gap-gutter-md">
      <div className="flex items-center justify-between">
        <h2 className="font-headline text-title-md text-on-surface">Filters</h2>
        <button
          type="button"
          onClick={resetFilters}
          className="font-label text-label-sm text-primary hover:underline"
        >
          Reset
        </button>
      </div>

      <div className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-md text-on-surface">Search Food</span>
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Biryani, Veg Thali..."
          className="rounded border border-outline-variant bg-surface px-gutter-sm py-2 text-body-sm focus:border-primary focus:ring-primary"
        />
      </div>

      <div className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-md text-on-surface">Real-Time Location</span>
        <LocationSelectorBar />
      </div>

      <div className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-md text-on-surface">Category</span>
        <div className="flex flex-col gap-gutter-xs text-body-sm text-on-surface-variant">
          {CATEGORY_OPTIONS.map((cat) => (
            <label key={cat} className="inline-flex items-center gap-gutter-xs capitalize">
              <input
                type="checkbox"
                checked={selectedCategories.includes(cat)}
                onChange={() => toggleCategory(cat)}
                className="rounded text-primary focus:ring-primary"
              />
              <span>{cat}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-md text-on-surface">Price Range</span>
        <select
          value={priceRange}
          onChange={(e) => {
            setPriceRange(e.target.value);
            setPage(1);
          }}
          className="rounded border border-outline-variant bg-surface px-gutter-sm py-2 text-body-sm focus:border-primary focus:ring-primary"
        >
          <option value="">Any Price</option>
          <option value="under50">Under ₹50</option>
          <option value="50to100">₹50 – ₹100</option>
          <option value="100to200">₹100 – ₹200</option>
        </select>
      </div>

      <div className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-md text-on-surface">Distance (Straight-Line)</span>
        <select
          value={maxDistanceKm}
          onChange={(e) => {
            setMaxDistanceKm(e.target.value);
            setPage(1);
          }}
          className="rounded border border-outline-variant bg-surface px-gutter-sm py-2 text-body-sm focus:border-primary focus:ring-primary"
        >
          <option value="all">All Distances</option>
          <option value="50">Within 50 km</option>
          <option value="25">Within 25 km</option>
          <option value="15">Within 15 km</option>
          <option value="5">Within 5 km</option>
          <option value="2">Within 2 km</option>
        </select>
      </div>

      <div className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-md text-on-surface">Pickup Deadline</span>
        <select
          value={deadlineFilter}
          onChange={(e) => {
            setDeadlineFilter(e.target.value);
            setPage(1);
          }}
          className="rounded border border-outline-variant bg-surface px-gutter-sm py-2 text-body-sm focus:border-primary focus:ring-primary"
        >
          <option value="">Any Active Window</option>
          <option value="2h">Closing in 2 hours</option>
          <option value="4h">Closing in 4 hours</option>
          <option value="today">Today</option>
        </select>
      </div>

      <label className="inline-flex items-center gap-gutter-xs text-body-sm text-on-surface cursor-pointer">
        <input
          type="checkbox"
          checked={mysteryOnly}
          onChange={(e) => {
            setMysteryOnly(e.target.checked);
            setPage(1);
          }}
          className="rounded text-primary focus:ring-primary"
        />
        <span>Surprise Food Boxes Only</span>
      </label>
    </div>
  );

  return (
    <CustomerLayout
      searchQuery={search}
      onSearchSubmit={(q) => {
        setSearch(q);
        setPage(1);
      }}
    >
      <div className="max-w-7xl w-full mx-auto px-gutter-md lg:px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
              Explore Surplus Food
            </h1>
            <p className="text-body-md text-on-surface-variant">
              Showing {pagination.total} verified surplus listings in {location.label}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <div className="inline-flex rounded-lg border border-outline-variant bg-surface p-0.5">
              {[
                { id: 'all', label: 'All Food' },
                { id: 'discounted', label: 'Discounted' },
                { id: 'donation', label: 'Free Donations' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setListingTypeFilter(tab.id);
                    setPage(1);
                  }}
                  className={`px-gutter-sm py-1.5 rounded-md font-label text-label-sm transition-colors ${
                    listingTypeFilter === tab.id
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-gutter-xs text-body-sm text-on-surface-variant">
              <span>Sort by:</span>
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
                className="rounded border border-outline-variant bg-surface px-gutter-sm py-2 text-body-sm text-on-surface focus:border-primary focus:ring-primary"
              >
                <option value="newest">Newest</option>
                <option value="lowest_price">Lowest Price</option>
              </select>
            </label>
            <div className="inline-flex rounded-lg border border-outline-variant bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-2.5 py-1.5 rounded-md font-label text-label-sm inline-flex items-center gap-1 ${
                  viewMode === 'grid' ? 'bg-primary-forest text-warm-ivory' : 'text-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">grid_view</span>
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`px-2.5 py-1.5 rounded-md font-label text-label-sm inline-flex items-center gap-1 ${
                  viewMode === 'map' ? 'bg-primary-forest text-warm-ivory' : 'text-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">map</span>
                <span>Locations</span>
              </button>
            </div>
            <Button
              variant="secondary"
              size="sm"
              leftIcon="tune"
              onClick={() => setMobileFilterOpen(true)}
              className="lg:hidden"
            >
              Filters
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Desktop Sticky Filter Panel */}
          <aside className="hidden lg:block lg:col-span-3 lg:sticky lg:top-20 bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm">
            {renderFilterFields()}
          </aside>

          {/* Responsive Food Grid */}
          <div className="lg:col-span-9 flex flex-col gap-gutter-lg">
            <ErrorBanner message={error} onRetry={fetchListings} />

            {usingGlobalFallback && (
              <div className="bg-info-container text-on-info-container rounded-lg px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm text-body-sm">
                <span>
                  No surplus kitchens found within {maxDistanceKm} km of{' '}
                  <strong>{location.label}</strong> — showing available listings across all
                  SurplusGuard cities.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    clearToAllLocations();
                    setPage(1);
                  }}
                  className="font-label text-label-sm underline shrink-0"
                >
                  Switch to All Locations
                </button>
              </div>
            )}

            {loading ? (
              <CardSkeleton count={6} />
            ) : listings.length === 0 ? (
              <EmptyState
                icon="search_off"
                title="No matching surplus food found"
                description="Try removing some filters or expanding the distance radius."
                actionLabel="Reset Filters"
                onAction={resetFilters}
              />
            ) : (
              <>
                {viewMode === 'map' ? (
                  <div className="bg-surface border border-outline-variant rounded-xl p-gutter-md flex flex-col gap-3 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-outline-variant">
                      <span className="font-headline text-title-md text-on-surface">
                        Pickup Kitchen Locations (OpenStreetMap)
                      </span>
                      <span className="text-body-sm text-on-surface-variant">
                        Distances shown are straight-line estimates from your selected point.
                      </span>
                    </div>
                    <OpenStreetMapPreview
                      coords={
                        listings[0]?.location?.coordinates ||
                        listings[0]?.restaurantId?.location?.coordinates ||
                        currentCoords
                      }
                      label={location.label || 'Nearby Pickup Kitchens'}
                      heightClass="h-64"
                    />
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {listings.map((item) => {
                        const rest = item.restaurantId && typeof item.restaurantId === 'object' ? item.restaurantId : {};
                        const coords = item.location?.coordinates || rest.location?.coordinates;
                        const dist = calculateDistanceKm(currentCoords, coords);
                        const mapHref = Array.isArray(coords)
                          ? `https://www.openstreetmap.org/?mlat=${coords[1]}&mlon=${coords[0]}#map=15/${coords[1]}/${coords[0]}`
                          : null;
                        return (
                          <div
                            key={item._id}
                            className="p-3.5 rounded-lg border border-outline-variant bg-surface-container-low/40 flex flex-col justify-between gap-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="font-headline text-title-md text-on-surface">{item.foodName}</p>
                                <p className="text-body-sm text-on-surface-variant">
                                  {rest.restaurantName || 'Verified Kitchen'} • {rest.address || 'Pickup counter'}
                                </p>
                              </div>
                              <span className="font-headline text-title-md text-primary shrink-0">
                                {item.listingType === 'donation' ? 'Free' : formatCurrency(item.discountedPrice)}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-label-sm">
                              <span className="text-on-surface-variant">
                                {dist !== null ? `~${dist} km straight-line` : 'City-wide pickup'} •{' '}
                                {item.quantityAvailable} {item.quantityUnit}
                              </span>
                              <div className="flex items-center gap-3">
                                {mapHref && (
                                  <a
                                    href={mapHref}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-primary font-label hover:underline"
                                  >
                                    Open Map ↗
                                  </a>
                                )}
                                <Link
                                  to={`/food/${item._id}`}
                                  className="text-primary-forest font-label hover:underline"
                                >
                                  View →
                                </Link>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg">
                    {listings.map((item) => (
                      <FoodCard key={item._id} listing={item} userCoords={currentCoords} />
                    ))}
                  </div>
                )}

                <Pagination
                  page={pagination.page}
                  pages={pagination.pages}
                  onPageChange={(next) => setPage(next)}
                />
              </>
            )}
          </div>
        </div>
      </div>

      <Drawer
        open={mobileFilterOpen}
        onClose={() => setMobileFilterOpen(false)}
        title="Filter Marketplace"
      >
        {renderFilterFields()}
      </Drawer>
    </CustomerLayout>
  );
};

export default ExploreFoodPage;
