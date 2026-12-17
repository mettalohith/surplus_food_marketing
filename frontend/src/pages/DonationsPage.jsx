import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import CustomerLayout from '../layouts/CustomerLayout';
import FoodCard from '../components/FoodCard';
import ErrorBanner from '../components/ErrorBanner';
import EmptyState from '../components/EmptyState';
import LocationSelectorBar from '../components/LocationSelectorBar';
import OpenStreetMapPreview from '../components/OpenStreetMapPreview';
import { CardSkeleton, Pagination, StatusBadge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLocationContext } from '../context/LocationContext';
import foodService from '../services/foodService';
import { extractErrorMessage } from '../services/api';

const CATEGORY_OPTIONS = ['meals', 'biryani', 'breakfast', 'bakery', 'snacks', 'desserts', 'beverages', 'groceries'];

export const DonationsPage = () => {
  const { user, demoMode, isAuthenticated } = useAuth();
  const isNgoActive =
    user?.verificationStatus === 'verified' ||
    (user?.verificationStatus === 'demo_verified' && demoMode);
  const { location, currentCoords, isFilteredByLocation, clearToAllLocations } = useLocationContext();

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [minQuantity, setMinQuantity] = useState('');
  const [deadlineFilter, setDeadlineFilter] = useState('');
  const [pickupDeliveryOption, setPickupDeliveryOption] = useState('');
  const [viewMode, setViewMode] = useState('grid');
  const [page, setPage] = useState(1);

  const [listings, setListings] = useState([]);
  const [usingGlobalFallback, setUsingGlobalFallback] = useState(false);
  const [pagination, setPagination] = useState({ total: 0, page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDonations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 12 };
      if (search.trim()) params.search = search.trim();
      if (category) params.category = category;
      if (minQuantity) params.minQuantity = minQuantity;
      if (pickupDeliveryOption) params.pickupDeliveryOption = pickupDeliveryOption;

      if (isFilteredByLocation && Array.isArray(currentCoords)) {
        params.lng = currentCoords[0];
        params.lat = currentCoords[1];
        params.maxDistanceKm = 15;
      }

      if (deadlineFilter === '4h') {
        params.deadlineBefore = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
      } else if (deadlineFilter === 'today') {
        const end = new Date();
        end.setHours(23, 59, 59, 999);
        params.deadlineBefore = end.toISOString();
      }

      let res = await foodService.getDonations(params);
      let nextListings = res.data?.listings || [];
      let usedFallback = false;

      if (isFilteredByLocation && nextListings.length === 0 && page === 1) {
        const fallbackParams = { ...params };
        delete fallbackParams.lng;
        delete fallbackParams.lat;
        delete fallbackParams.maxDistanceKm;
        res = await foodService.getDonations(fallbackParams);
        nextListings = res.data?.listings || [];
        usedFallback = nextListings.length > 0;
      }

      setListings(nextListings);
      setUsingGlobalFallback(usedFallback);
      setPagination(res.data?.pagination || { total: 0, page: 1, pages: 1 });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load free donation listings.'));
    } finally {
      setLoading(false);
    }
  }, [search, category, minQuantity, pickupDeliveryOption, isFilteredByLocation, currentCoords, deadlineFilter, page]);

  useEffect(() => {
    loadDonations();
  }, [loadDonations]);

  const resetFilters = () => {
    setSearch('');
    setCategory('');
    setMinQuantity('');
    setDeadlineFilter('');
    setPickupDeliveryOption('');
    clearToAllLocations();
    setPage(1);
  };

  return (
    <CustomerLayout
      searchQuery={search}
      onSearchSubmit={(q) => {
        setSearch(q);
        setPage(1);
      }}
    >
      <div className="max-w-7xl w-full mx-auto px-gutter-md lg:px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        {/* Hero / Role Callout */}
        <section className="bg-surface border border-outline-variant rounded-xl p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs max-w-2xl">
            <span className="self-start px-3 py-1 rounded-full bg-donation-highlight text-on-donation-highlight font-label text-label-sm">
              Zero-Cost Community Food Rescue • ₹0
            </span>
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
              Free Food Donations
            </h1>
            <p className="text-body-md text-on-surface-variant">
              Verified restaurants and kitchens donate fresh surplus meals at ₹0 for admin-verified
              NGOs, orphanages, and community shelters. Showing {pagination.total} active donation
              listings in {location.label}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            {isAuthenticated && user?.role === 'ngo' ? (
              <Link
                to="/ngo/find-food"
                className="px-gutter-lg py-2.5 rounded bg-primary text-on-primary font-label text-label-md hover:bg-on-primary-container transition-colors"
              >
                Open NGO Donation Portal
              </Link>
            ) : isAuthenticated && user?.role === 'restaurant' ? (
              <Link
                to="/restaurant/add-listing"
                className="px-gutter-lg py-2.5 rounded bg-primary text-on-primary font-label text-label-md hover:bg-on-primary-container transition-colors"
              >
                + Donate Surplus Food
              </Link>
            ) : (
              <>
                <Link
                  to="/register"
                  className="px-gutter-lg py-2.5 rounded bg-primary text-on-primary font-label text-label-md hover:bg-on-primary-container transition-colors"
                >
                  Register as NGO / Kitchen
                </Link>
                {!isAuthenticated && (
                  <Link
                    to="/login"
                    className="px-gutter-md py-2.5 rounded border border-outline-variant bg-surface font-label text-label-md text-on-surface hover:bg-surface-container"
                  >
                    NGO Login
                  </Link>
                )}
              </>
            )}
          </div>
        </section>

        {/* Filters */}
        <section className="bg-surface border border-outline-variant rounded-lg p-gutter-md grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-gutter-sm items-center">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search donated meals..."
            className="rounded border border-outline-variant px-gutter-sm py-2 text-body-sm"
          />
          <div className="lg:col-span-2">
            <LocationSelectorBar />
          </div>
          <select
            aria-label="Donation category"
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="rounded border border-outline-variant px-gutter-sm py-2 text-body-sm"
          >
            <option value="">All Categories</option>
            {CATEGORY_OPTIONS.map((cat) => (
              <option key={cat} value={cat} className="capitalize">
                {cat.charAt(0).toUpperCase() + cat.slice(1)}
              </option>
            ))}
          </select>
          <select
            aria-label="Minimum quantity"
            value={minQuantity}
            onChange={(e) => {
              setMinQuantity(e.target.value);
              setPage(1);
            }}
            className="rounded border border-outline-variant px-gutter-sm py-2 text-body-sm"
          >
            <option value="">Any Quantity</option>
            <option value="10">10+ Units</option>
            <option value="20">20+ Units</option>
            <option value="30">30+ Units</option>
          </select>
          <select
            aria-label="Pickup or Delivery"
            value={pickupDeliveryOption}
            onChange={(e) => {
              setPickupDeliveryOption(e.target.value);
              setPage(1);
            }}
            className="rounded border border-outline-variant px-gutter-sm py-2 text-body-sm"
          >
            <option value="">Pickup or Delivery</option>
            <option value="ngo_pickup">NGO Self-Pickup</option>
            <option value="restaurant_delivery">Delivery Available</option>
            <option value="flexible">Flexible</option>
          </select>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-gutter-sm text-body-sm text-on-surface-variant">
          <div className="flex items-center gap-gutter-sm">
            <span>Deadline:</span>
            {[
              { id: '', label: 'Any' },
              { id: '4h', label: 'Within 4 hours' },
              { id: 'today', label: 'Today' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setDeadlineFilter(opt.id);
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-full font-label text-label-sm border ${
                  deadlineFilter === opt.id
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-surface border-outline-variant text-on-surface-variant'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-lg border border-outline-variant bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`px-2.5 py-1 rounded-md font-label text-label-sm inline-flex items-center gap-1 ${
                  viewMode === 'grid' ? 'bg-primary-forest text-warm-ivory' : 'text-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">grid_view</span>
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('map')}
                className={`px-2.5 py-1 rounded-md font-label text-label-sm inline-flex items-center gap-1 ${
                  viewMode === 'map' ? 'bg-primary-forest text-warm-ivory' : 'text-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">map</span>
                <span>OpenStreetMap</span>
              </button>
            </div>
            <button
              type="button"
              onClick={resetFilters}
              className="font-label text-label-sm text-primary hover:underline"
            >
              Reset Filters
            </button>
          </div>
        </div>

        <ErrorBanner message={error} onRetry={loadDonations} />

        {usingGlobalFallback && (
          <div className="bg-info-container text-on-info-container rounded-lg px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm text-body-sm">
            <span>
              No free donations found within 15 km of <strong>{location.label}</strong> — showing
              available donations across all SurplusGuard cities.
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
            icon="volunteer_activism"
            title="No free donations match your filters"
            description="Try clearing filters or check back shortly as partner kitchens publish surplus donations."
            actionLabel="Clear Filters"
            onAction={resetFilters}
          />
        ) : (
          <>
            {isAuthenticated && user?.role === 'ngo' && !isNgoActive && (
              <div className="bg-warning-container text-on-warning-container rounded-lg p-3 text-body-sm flex items-center justify-between gap-2">
                <span>
                  Your NGO verification status must be verified before reserving donations.
                </span>
                <StatusBadge status={user?.verificationStatus || 'pending'} />
              </div>
            )}
            {isAuthenticated && user?.role === 'ngo' && user?.verificationStatus === 'demo_verified' && demoMode && (
              <div className="bg-success-container/70 border border-primary/30 text-on-success-container rounded-lg p-3 text-body-sm flex items-center justify-between gap-2">
                <span>
                  Demo Mode active: Your NGO account can browse and reserve free surplus food donations.
                </span>
                <StatusBadge status="demo_verified" icon="check_circle" />
              </div>
            )}
            {viewMode === 'map' ? (
              <div className="flex flex-col gap-gutter-md">
                <OpenStreetMapPreview
                  coords={listings[0]?.location?.coordinates || listings[0]?.restaurantId?.location?.coordinates || currentCoords}
                  label={location.label || 'Nearby Food Donations'}
                  heightClass="h-72"
                />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  {listings.map((item) => {
                    const rest = item.restaurantId && typeof item.restaurantId === 'object' ? item.restaurantId : {};
                    const coords = item.location?.coordinates || rest.location?.coordinates;
                    return (
                      <div key={item._id} className="bg-surface border border-outline-variant rounded-lg p-gutter-md flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-headline text-title-md text-on-surface">{item.foodName}</h3>
                            <p className="text-body-sm text-on-surface-variant">
                              {rest.restaurantName || 'Verified Kitchen'} • {rest.address || 'Pickup counter'}
                            </p>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-donation-highlight text-on-donation-highlight font-label text-label-sm">
                            Free ₹0
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-label-sm">
                          <span className="text-on-surface-variant">
                            {item.quantityAvailable} {item.quantityUnit} remaining
                          </span>
                          <div className="flex items-center gap-3">
                            {Array.isArray(coords) && (
                              <a
                                href={`https://www.openstreetmap.org/?mlat=${coords[1]}&mlon=${coords[0]}#map=15/${coords[1]}/${coords[0]}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-primary font-label hover:underline"
                              >
                                Directions ↗
                              </a>
                            )}
                            <Link
                              to={user?.role === 'ngo' ? `/ngo/donations/${item._id}` : `/food/${item._id}`}
                              className="text-primary-forest font-label hover:underline"
                            >
                              {user?.role === 'ngo' ? 'Request →' : 'View →'}
                            </Link>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
                {listings.map((item) => (
                  <FoodCard
                    key={item._id}
                    listing={item}
                    userCoords={currentCoords}
                    actionLabel={user?.role === 'ngo' ? 'Request Donation' : 'View Donation'}
                    to={user?.role === 'ngo' ? `/ngo/donations/${item._id}` : `/food/${item._id}`}
                  />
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
    </CustomerLayout>
  );
};

export default DonationsPage;
