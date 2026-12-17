import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PortalLayout from '../../layouts/PortalLayout';
import ErrorBanner from '../../components/ErrorBanner';
import { StatCard, DashboardSkeleton, StatusBadge, DataTable } from '../../components/ui';
import restaurantService from '../../services/restaurantService';
import orderService from '../../services/orderService';
import donationService from '../../services/donationService';
import activityService from '../../services/activityService';
import ActivityTimeline from '../../components/ActivityTimeline';
import { useAuth } from '../../context/AuthContext';
import { extractErrorMessage } from '../../services/api';
import { formatCurrency, formatDateTime } from '../../utils/formatters';

export const RestaurantDashboardPage = () => {
  const { demoMode } = useAuth();
  const [stats, setStats] = useState(null);
  const [recentOrders, setRecentOrders] = useState([]);
  const [recentDonations, setRecentDonations] = useState([]);
  const [listings, setListings] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, ordRes, donRes, listRes, actRes] = await Promise.all([
        restaurantService.getDashboard(),
        orderService.getRestaurantOrders({ limit: 4 }),
        donationService.getRestaurantRequests({ limit: 4 }),
        restaurantService.getMyListings({ limit: 6 }),
        activityService.getTimeline({ scope: 'restaurant', limit: 10 }).catch(() => ({ data: { activities: [] } })),
      ]);
      setStats(dashRes.data);
      setRecentOrders(ordRes.data?.orders || []);
      setRecentDonations(donRes.data?.requests || []);
      setListings(listRes.data?.listings || []);
      setActivities(actRes.data?.activities || []);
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

      {stats && stats.verificationStatus === 'demo_verified' && (stats.demoMode ?? demoMode) && (
        <div className="bg-success-container/70 border border-primary/30 text-on-success-container rounded-lg p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-title-lg text-primary" aria-hidden="true">
              check_circle
            </span>
            <span className="text-body-md font-medium">
              Demo Mode: Your restaurant account is enabled for prototype testing. You can now publish surplus food listings.
            </span>
          </div>
          <StatusBadge status="demo_verified" icon="check_circle" />
        </div>
      )}

      {stats && stats.verificationStatus === 'demo_verified' && !(stats.demoMode ?? demoMode) && (
        <div className="bg-warning-container border border-accent text-on-warning-container rounded-lg p-gutter-md flex items-center gap-gutter-sm">
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            hourglass_top
          </span>
          <span className="text-body-md font-medium">
            Demo Mode is currently disabled. Your <strong>Demo Verified</strong> account requires
            administrator FSSAI approval before publishing live listings.
          </span>
        </div>
      )}

      {stats &&
        stats.verificationStatus !== 'verified' &&
        stats.verificationStatus !== 'demo_verified' && (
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
        <DashboardSkeleton />
      ) : (
        <>
          {/* Summary Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-gutter-md">
            <StatCard
              icon="inventory_2"
              label="Total Listings"
              value={stats?.totalListings ?? listings.length}
              hint={`${stats?.activeListings ?? 0} live now`}
            />
            <StatCard
              variant="sage"
              icon="storefront"
              label="Active Listings"
              value={stats?.activeListings ?? 0}
              hint="Visible on marketplace"
            />
            <StatCard
              variant="amber"
              icon="pending_actions"
              label="Pending Orders"
              value={stats?.pendingOrders ?? 0}
              hint={`${stats?.totalDiscountedOrders ?? 0} total orders`}
            />
            <StatCard
              icon="task_alt"
              label="Completed Sales"
              value={stats?.completedSales ?? 0}
              hint="Verified pickups"
            />
            <StatCard
              variant="sage"
              icon="volunteer_activism"
              label="Donations Completed"
              value={stats?.donationsCompleted ?? 0}
              hint={`${stats?.pendingDonations ?? 0} active requests`}
            />
            <StatCard
              variant="forest"
              icon="currency_rupee"
              label="Revenue Recovered"
              value={stats?.revenueRecovered ?? 0}
              prefix="₹"
              hint="From completed sales"
            />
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
                          <StatusBadge status={item.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {stats?.listingPerformance?.length > 0 && (
            <section className="flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-on-surface">
                Food Listing Performance
              </h2>
              <DataTable
                data={stats.listingPerformance}
                emptyText="No listing performance data yet."
                columns={[
                  {
                    key: 'foodName',
                    label: 'Listing',
                    sortable: true,
                    render: (row) => (
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-on-surface">{row.foodName}</span>
                        <StatusBadge
                          status={row.listingType}
                          label={row.listingType === 'donation' ? 'Donation' : 'Discounted'}
                        />
                      </div>
                    ),
                  },
                  {
                    key: 'quantityAvailable',
                    label: 'Available',
                    sortable: true,
                    render: (row) => <span className="tabular-nums">{row.quantityAvailable}</span>,
                  },
                  {
                    key: 'quantityReserved',
                    label: 'Reserved',
                    sortable: true,
                    render: (row) => (
                      <span className="tabular-nums">{row.quantityReserved ?? 0}</span>
                    ),
                  },
                  {
                    key: 'quantityCompleted',
                    label: 'Completed',
                    sortable: true,
                    render: (row) => (
                      <span className="tabular-nums font-medium text-primary">
                        {row.quantityCompleted ?? 0}
                      </span>
                    ),
                  },
                  {
                    key: 'status',
                    label: 'Status',
                    render: (row) => <StatusBadge status={row.status} />,
                  },
                ]}
              />
            </section>
          )}

          <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg">
            <ActivityTimeline items={activities} title="Recent Kitchen Activity Timeline" />
          </section>
        </>
      )}
    </PortalLayout>
  );
};

export default RestaurantDashboardPage;
