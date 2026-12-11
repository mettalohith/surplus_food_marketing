import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import restaurantService from '../../services/restaurantService';
import orderService from '../../services/orderService';
import donationService from '../../services/donationService';
import { extractErrorMessage } from '../../services/api';
import { formatCurrency, formatDateTime } from '../../utils/formatters';

export const RestaurantDashboardPage = () => {
  const [stats, setStats] = useState(null);
  const [recentOrders, setRecentOrders] = useState([]);
  const [recentDonations, setRecentDonations] = useState([]);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, ordRes, donRes, listRes] = await Promise.all([
        restaurantService.getDashboard(),
        orderService.getRestaurantOrders({ limit: 4 }),
        donationService.getRestaurantRequests({ limit: 4 }),
        restaurantService.getMyListings({ limit: 6 }),
      ]);
      setStats(dashRes.data);
      setRecentOrders(ordRes.data?.orders || []);
      setRecentDonations(donRes.data?.requests || []);
      setListings(listRes.data?.listings || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load restaurant dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <PortalLayout
      portalType="restaurant"
      title="Restaurant Dashboard"
      headerRight={
        <Link
          to="/restaurant/add-listing"
          className="inline-flex items-center gap-gutter-xs bg-primary text-on-primary px-gutter-md py-2 rounded font-label text-label-md hover:bg-on-primary-container transition-colors"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            add
          </span>
          <span>Add Food Listing</span>
        </Link>
      }
    >
      <ErrorBanner message={error} onRetry={loadDashboard} />

      {stats && stats.verificationStatus !== 'verified' && (
        <div className="bg-warning-container border border-accent text-on-warning-container rounded-lg p-gutter-md flex items-center gap-gutter-sm">
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            hourglass_top
          </span>
          <span className="text-body-md font-medium">
            Your restaurant verification is currently <strong>{stats.verificationStatus}</strong>.
            An administrator must approve your FSSAI license before you can publish listings.
          </span>
        </div>
      )}

      {loading ? (
        <LoadingSpinner label="Loading restaurant portal..." />
      ) : (
        <>
          {/* Summary Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-gutter-md">
            <article className="bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-surface-variant">Active Food Listings</span>
              <p className="font-headline text-headline-md text-on-surface mt-gutter-xs tabular-nums">
                {stats?.activeListings ?? 0}
              </p>
              <span className="text-label-sm text-primary font-label">Live on marketplace</span>
            </article>
            <article className="bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-surface-variant">Total Orders</span>
              <p className="font-headline text-headline-md text-on-surface mt-gutter-xs tabular-nums">
                {stats?.totalDiscountedOrders ?? 0}
              </p>
              <span className="text-label-sm text-on-surface-variant">Discounted channel</span>
            </article>
            <article className="bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-surface-variant">Completed Sales</span>
              <p className="font-headline text-headline-md text-on-surface mt-gutter-xs tabular-nums">
                {stats?.completedSales ?? 0}
              </p>
              <span className="text-label-sm text-primary font-label">Verified pickups</span>
            </article>
            <article className="bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-surface-variant">Completed Donations</span>
              <p className="font-headline text-headline-md text-on-surface mt-gutter-xs tabular-nums">
                {stats?.donationsCompleted ?? 0}
              </p>
              <span className="text-label-sm text-on-surface-variant">Collected by NGOs</span>
            </article>
            <article className="bg-primary-container border border-outline-variant rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-primary-container">Revenue Recovered</span>
              <p className="font-headline text-headline-md text-on-primary-container mt-gutter-xs tabular-nums">
                {formatCurrency(stats?.revenueRecovered ?? 0)}
              </p>
              <span className="text-label-sm text-on-primary-container font-label">
                From completed sales
              </span>
            </article>
          </section>

          {/* Recent Orders & Recent Donation Requests */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-lg text-on-surface">
                  Recent Customer Orders
                </h2>
                <Link
                  to="/restaurant/orders"
                  className="font-label text-label-md text-primary hover:underline"
                >
                  Manage all
                </Link>
              </div>
              {recentOrders.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">No customer orders yet.</p>
              ) : (
                <div className="divide-y divide-outline-variant">
                  {recentOrders.map((ord) => (
                    <div
                      key={ord._id}
                      className="py-gutter-sm flex items-center justify-between gap-gutter-sm"
                    >
                      <div>
                        <p className="font-title text-title-sm text-on-surface">
                          {ord.orderId} • {ord.customerId?.name || 'Customer'}
                        </p>
                        <p className="text-body-sm text-on-surface-variant">
                          {ord.items.map((i) => `${i.quantity} × ${i.foodNameSnapshot}`).join(', ')}{' '}
                          • {formatCurrency(ord.totalAmount)}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-surface-container font-label text-label-sm capitalize">
                        {ord.orderStatus.replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-lg text-on-surface">
                  Recent Donation Requests
                </h2>
                <Link
                  to="/restaurant/donations"
                  className="font-label text-label-md text-primary hover:underline"
                >
                  Review requests
                </Link>
              </div>
              {recentDonations.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">No donation requests yet.</p>
              ) : (
                <div className="divide-y divide-outline-variant">
                  {recentDonations.map((don) => (
                    <div
                      key={don._id}
                      className="py-gutter-sm flex items-center justify-between gap-gutter-sm"
                    >
                      <div>
                        <p className="font-title text-title-sm text-on-surface">
                          {don.ngoId?.ngoDetails?.organizationName || don.ngoId?.name || 'NGO'}
                        </p>
                        <p className="text-body-sm text-on-surface-variant">
                          {don.foodListingId?.foodName} • {don.requestedQuantity}{' '}
                          {don.foodListingId?.quantityUnit || 'units'}
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-donation-highlight text-on-donation-highlight font-label text-label-sm capitalize">
                        {don.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Active Listings & Availability Table */}
          <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-lg text-on-surface">
                Active Listings &amp; Availability
              </h2>
              <Link
                to="/restaurant/listings"
                className="font-label text-label-md text-primary hover:underline"
              >
                Manage Listings
              </Link>
            </div>
            {listings.length === 0 ? (
              <p className="text-body-sm text-on-surface-variant">
                You have not published any surplus food listings yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-surface-container-low border-b border-outline-variant">
                    <tr>
                      <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant">
                        Listing
                      </th>
                      <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant">
                        Type
                      </th>
                      <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant">
                        Remaining
                      </th>
                      <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant">
                        Price
                      </th>
                      <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant">
                        Deadline
                      </th>
                      <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant text-body-md">
                    {listings.map((item) => (
                      <tr key={item._id}>
                        <td className="px-gutter-md py-3 font-medium text-on-surface">
                          {item.foodName}
                        </td>
                        <td className="px-gutter-md py-3">
                          {item.listingType === 'donation' ? (
                            <span className="px-2 py-0.5 rounded-full bg-donation-highlight text-on-donation-highlight font-label text-label-sm">
                              Free Donation
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-discount-highlight text-on-discount-highlight font-label text-label-sm">
                              Discounted
                            </span>
                          )}
                        </td>
                        <td className="px-gutter-md py-3 tabular-nums">
                          {item.quantityAvailable} {item.quantityUnit}
                        </td>
                        <td className="px-gutter-md py-3 tabular-nums">
                          {item.listingType === 'donation' ? (
                            <span className="font-semibold text-primary">Free</span>
                          ) : (
                            formatCurrency(item.discountedPrice)
                          )}
                        </td>
                        <td className="px-gutter-md py-3 text-body-sm">
                          {formatDateTime(item.pickupDeadline)}
                        </td>
                        <td className="px-gutter-md py-3">
                          <span className="px-2.5 py-0.5 rounded-full bg-surface-container font-label text-label-sm capitalize">
                            {item.status.replace(/_/g, ' ')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </PortalLayout>
  );
};

export default RestaurantDashboardPage;
