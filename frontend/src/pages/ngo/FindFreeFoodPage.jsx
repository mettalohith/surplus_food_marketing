import { useCallback, useEffect, useState } from 'react';
import PortalLayout from '../../layouts/PortalLayout';
import FoodCard from '../../components/FoodCard';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import EmptyState from '../../components/EmptyState';
import foodService from '../../services/foodService';
import { extractErrorMessage } from '../../services/api';
import { VIJAYAWADA_LOCATIONS } from '../../utils/formatters';

export const FindFreeFoodPage = () => {
  const [search, setSearch] = useState('');
  const [locationIdx, setLocationIdx] = useState(0);
  const [category, setCategory] = useState('');
  const [minQuantity, setMinQuantity] = useState('');
  const [deadlineFilter, setDeadlineFilter] = useState('');
  const [pickupDeliveryOption, setPickupDeliveryOption] = useState('');

  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const selectedLoc = VIJAYAWADA_LOCATIONS[locationIdx] || VIJAYAWADA_LOCATIONS[0];

  const loadDonations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: 30 };
      if (search.trim()) params.search = search.trim();
      if (category) params.category = category;
      if (minQuantity) params.minQuantity = minQuantity;
      if (pickupDeliveryOption) params.pickupDeliveryOption = pickupDeliveryOption;
      if (locationIdx > 0) {
        params.lng = selectedLoc.coords[0];
        params.lat = selectedLoc.coords[1];
        params.maxDistanceKm = 15;
      }
      if (deadlineFilter === '4h') {
        params.deadlineBefore = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
      } else if (deadlineFilter === 'today') {
        const end = new Date();
        end.setHours(23, 59, 59, 999);
        params.deadlineBefore = end.toISOString();
      }

      // Strictly fetch donation-type listings
      const res = await foodService.getDonations(params);
      setListings(res.data?.listings || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load free donation listings.'));
    } finally {
      setLoading(false);
    }
  }, [search, category, minQuantity, pickupDeliveryOption, locationIdx, selectedLoc.coords, deadlineFilter]);

  useEffect(() => {
    loadDonations();
  }, [loadDonations]);

  return (
    <PortalLayout
      portalType="ngo"
      title="Find Free Food Donations"
      headerRight={
        <span className="px-2.5 py-1 rounded-full bg-donation-highlight text-on-donation-highlight font-label text-label-sm">
          Verified NGO Access
        </span>
      }
    >
      {/* Filters */}
      <section className="bg-surface border border-outline-variant rounded-lg p-gutter-md grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-gutter-sm">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search food..."
          className="rounded border border-outline-variant px-gutter-sm py-2 text-body-sm"
        />
        <select
          aria-label="Location"
          value={locationIdx}
          onChange={(e) => setLocationIdx(Number(e.target.value))}
          className="rounded border border-outline-variant px-gutter-sm py-2 text-body-sm"
        >
          {VIJAYAWADA_LOCATIONS.map((loc, idx) => (
            <option key={loc.label} value={idx}>
              {loc.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Food category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded border border-outline-variant px-gutter-sm py-2 text-body-sm"
        >
          <option value="">All Categories</option>
          <option value="meals">Meals</option>
          <option value="breakfast">Breakfast</option>
          <option value="bakery">Bakery</option>
          <option value="snacks">Snacks</option>
        </select>
        <select
          aria-label="Minimum quantity"
          value={minQuantity}
          onChange={(e) => setMinQuantity(e.target.value)}
          className="rounded border border-outline-variant px-gutter-sm py-2 text-body-sm"
        >
          <option value="">Any Quantity</option>
          <option value="10">10+ Units</option>
          <option value="20">20+ Units</option>
          <option value="30">30+ Units</option>
        </select>
        <select
          aria-label="Pickup deadline"
          value={deadlineFilter}
          onChange={(e) => setDeadlineFilter(e.target.value)}
          className="rounded border border-outline-variant px-gutter-sm py-2 text-body-sm"
        >
          <option value="">Any Deadline</option>
          <option value="4h">Within 4 hours</option>
          <option value="today">Today</option>
        </select>
        <select
          aria-label="Pickup or Delivery"
          value={pickupDeliveryOption}
          onChange={(e) => setPickupDeliveryOption(e.target.value)}
          className="rounded border border-outline-variant px-gutter-sm py-2 text-body-sm"
        >
          <option value="">Pickup or Delivery</option>
          <option value="ngo_pickup">NGO Self-Pickup</option>
          <option value="restaurant_delivery">Delivery Available</option>
          <option value="flexible">Flexible</option>
        </select>
      </section>

      <ErrorBanner message={error} onRetry={loadDonations} />

      {loading ? (
        <LoadingSpinner label="Loading free food donations..." />
      ) : listings.length === 0 ? (
        <EmptyState
          icon="volunteer_activism"
          title="No free donations match your filters"
          description="Try clearing filters or checking back shortly as partner kitchens publish surplus meals."
          actionLabel="Clear Filters"
          onAction={() => {
            setSearch('');
            setLocationIdx(0);
            setCategory('');
            setMinQuantity('');
            setDeadlineFilter('');
            setPickupDeliveryOption('');
          }}
        />
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg">
          {listings.map((item) => (
            <FoodCard
              key={item._id}
              listing={item}
              userCoords={selectedLoc.coords}
              actionLabel="Request Donation"
              to={`/ngo/donations/${item._id}`}
            />
          ))}
        </section>
      )}
    </PortalLayout>
  );
};

export default FindFreeFoodPage;
