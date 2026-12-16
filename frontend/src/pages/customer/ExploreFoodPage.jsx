import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CustomerLayout from '../../layouts/CustomerLayout';
import FoodCard from '../../components/FoodCard';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import EmptyState from '../../components/EmptyState';
import foodService from '../../services/foodService';
import { extractErrorMessage } from '../../services/api';
import { VIJAYAWADA_LOCATIONS } from '../../utils/formatters';

const CATEGORY_OPTIONS = ['meals', 'biryani', 'breakfast', 'bakery', 'snacks', 'desserts', 'beverages'];

export const ExploreFoodPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [locationIdx, setLocationIdx] = useState(0);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [priceRange, setPriceRange] = useState('');
  const [maxDistanceKm, setMaxDistanceKm] = useState('15');
  const [deadlineFilter, setDeadlineFilter] = useState('');
  const [mysteryOnly, setMysteryOnly] = useState(false);
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  const [listings, setListings] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const selectedLoc = VIJAYAWADA_LOCATIONS[locationIdx] || VIJAYAWADA_LOCATIONS[0];

  const fetchListings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        listingType: 'discounted',
        sort,
        page,
        limit: 9,
      };

      if (search.trim()) params.search = search.trim();
      if (selectedCategories.length) params.category = selectedCategories.join(',');
      if (mysteryOnly) params.isMysteryBox = 'true';

      if (priceRange === 'under50') {
        params.maxPrice = 50;
      } else if (priceRange === '50to100') {
        params.minPrice = 50;
        params.maxPrice = 100;
      } else if (priceRange === '100to200') {
        params.minPrice = 100;
        params.maxPrice = 200;
      }

      if (locationIdx > 0 || maxDistanceKm) {
        const [lng, lat] = selectedLoc.coords;
        params.lng = lng;
        params.lat = lat;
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

      const res = await foodService.getDiscounted(params);
      setListings(res.data?.listings || []);
      setPagination(res.data?.pagination || { total: 0, page: 1, pages: 1 });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load food listings.'));
    } finally {
      setLoading(false);
    }
  }, [search, selectedCategories, mysteryOnly, priceRange, maxDistanceKm, locationIdx, selectedLoc.coords, deadlineFilter, sort, page]);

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
    setLocationIdx(0);
    setSelectedCategories([]);
    setPriceRange('');
    setMaxDistanceKm('15');
    setDeadlineFilter('');
    setSort('newest');
    setPage(1);
    setSearchParams({});
  };

  return (
    <CustomerLayout
      selectedLocationIdx={locationIdx}
      onLocationChange={(idx) => {
        setLocationIdx(idx);
        setPage(1);
      }}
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
              Showing {pagination.total} verified surplus listings in {selectedLoc.label}
            </p>
          </div>
          <div className="flex items-center gap-gutter-sm">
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
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Filter Panel */}
          <aside className="lg:col-span-3 bg-surface border border-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-md">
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
              <span className="font-label text-label-md text-on-surface">Location</span>
              <select
                value={locationIdx}
                onChange={(e) => {
                  setLocationIdx(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded border border-outline-variant bg-surface px-gutter-sm py-2 text-body-sm focus:border-primary focus:ring-primary"
              >
                {VIJAYAWADA_LOCATIONS.map((loc, idx) => (
                  <option key={loc.label} value={idx}>
                    {loc.label}
                  </option>
                ))}
              </select>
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
              <span className="font-label text-label-md text-on-surface">Distance</span>
              <select
                value={maxDistanceKm}
                onChange={(e) => {
                  setMaxDistanceKm(e.target.value);
                  setPage(1);
                }}
                className="rounded border border-outline-variant bg-surface px-gutter-sm py-2 text-body-sm focus:border-primary focus:ring-primary"
              >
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
          </aside>

          {/* Responsive Food Grid */}
          <div className="lg:col-span-9 flex flex-col gap-gutter-lg">
            <ErrorBanner message={error} onRetry={fetchListings} />

            {loading ? (
              <LoadingSpinner label="Searching surplus meals..." />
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
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg">
                  {listings.map((item) => (
                    <FoodCard key={item._id} listing={item} userCoords={selectedLoc.coords} />
                  ))}
                </div>

                {pagination.pages > 1 && (
                  <div className="flex items-center justify-center gap-gutter-sm pt-gutter-sm">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => p - 1)}
                      className="px-gutter-md py-2 rounded border border-outline-variant bg-surface font-label text-label-sm disabled:opacity-50"
                    >
                      Previous
                    </button>
                    <span className="text-body-sm text-on-surface-variant">
                      Page {pagination.page} of {pagination.pages}
                    </span>
                    <button
                      type="button"
                      disabled={page >= pagination.pages}
                      onClick={() => setPage((p) => p + 1)}
                      className="px-gutter-md py-2 rounded border border-outline-variant bg-surface font-label text-label-sm disabled:opacity-50"
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </CustomerLayout>
  );
};

export default ExploreFoodPage;
