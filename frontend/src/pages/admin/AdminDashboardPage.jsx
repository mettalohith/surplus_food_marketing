import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PortalLayout from '../../layouts/PortalLayout';
import ErrorBanner from '../../components/ErrorBanner';
import { StatCard, DashboardSkeleton, StatusBadge, DataTable } from '../../components/ui';
import adminService from '../../services/adminService';
import { extractErrorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/formatters';

export const AdminDashboardPage = () => {
  const [stats, setStats] = useState(null);
  const [verifications, setVerifications] = useState({ restaurants: [], ngos: [] });
  const [complaints, setComplaints] = useState([]);
  const [activityLogs, setActivityLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, verRes, cmpRes, logRes] = await Promise.all([
        adminService.getDashboard(),
        adminService.getVerifications({ status: 'pending' }),
        adminService.getComplaints({ limit: 4 }),
        adminService.getActivityLogs({ limit: 12 }),
      ]);
      setStats(dashRes.data);
      setVerifications(verRes.data || { restaurants: [], ngos: [] });
      setComplaints(cmpRes.data?.complaints || []);
      setActivityLogs(logRes.data?.logs || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load admin overview.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const unitEntries = Object.entries(stats?.totalFoodCollectedByUnit || {});

  return (
    <PortalLayout
      portalType="admin"
      title="Admin Overview"
      headerRight={
        <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
          System Healthy
        </span>
      }
    >
      <ErrorBanner message={error} onRetry={loadOverview} />

      {loading ? (
        <DashboardSkeleton />
      ) : (
        <>
          {/* Complete MongoDB Overview Metrics */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <StatCard
              variant="sage"
              icon="storefront"
              label="Restaurants (Total / Active)"
              value={`${stats?.totalRestaurants ?? 0} / ${stats?.activeRestaurants ?? 0}`}
              hint={`${stats?.pendingRestaurants ?? 0} pending • ${stats?.verifiedRestaurants ?? 0} FSSAI verified`}
            />
            <StatCard
              variant="sage"
              icon="volunteer_activism"
              label="NGOs (Total / Active)"
              value={`${stats?.totalNgos ?? 0} / ${stats?.activeNgos ?? 0}`}
              hint={`${stats?.pendingNgos ?? 0} pending • ${stats?.demoVerifiedNgos ?? 0} demo`}
            />
            <StatCard
              icon="group"
              label="Total Customers"
              value={stats?.totalCustomers ?? 0}
              hint={`${stats?.totalUsers ?? 0} total platform accounts`}
            />
            <StatCard
              icon="inventory_2"
              label="Food Listings (Total / Active)"
              value={`${stats?.totalListings ?? 0} / ${stats?.activeListings ?? 0}`}
              hint={`${stats?.discountedListingsCount ?? 0} paid • ${stats?.donationListingsCount ?? 0} free donations`}
            />
            <StatCard
              icon="shopping_bag"
              label="Orders (Total / Completed)"
              value={`${stats?.totalOrders ?? 0} / ${stats?.completedOrders ?? 0}`}
              hint={`Revenue: ₹${(stats?.revenueGenerated ?? 0).toLocaleString('en-IN')}`}
            />
            <StatCard
              variant="forest"
              icon="local_shipping"
              label="Donations (Total / Completed)"
              value={`${stats?.totalDonations ?? 0} / ${stats?.completedDonations ?? 0}`}
              hint={`${stats?.openComplaints ?? 0} open complaints`}
            />
            <StatCard
              variant="sage"
              icon="eco"
              label="Food Rescued (kg)"
              value={stats?.foodRescuedKg ?? 0}
              hint="Calculated from completed pickups"
            />
            <StatCard
              variant="forest"
              icon="diversity_1"
              label="Estimated Meals Served"
              value={stats?.estimatedMealsServed ?? 0}
              hint="NGO beneficiaries + customer portions"
            />
          </section>

          {/* Pending Verifications & Recent Complaints */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-lg text-on-surface">
                  Pending Verification Requests
                </h2>
                <Link
                  to="/admin/verifications"
                  className="font-label text-label-md text-primary hover:underline"
                >
                  Review all
                </Link>
              </div>
              {verifications.restaurants.length === 0 && verifications.ngos.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">
                  No pending restaurant or NGO applications.
                </p>
              ) : (
                <div className="divide-y divide-outline-variant">
                  {verifications.ngos.slice(0, 2).map((ngo) => (
                    <div key={ngo._id} className="py-gutter-sm flex items-center justify-between">
                      <div>
                        <p className="font-title text-title-sm text-on-surface">
                          {ngo.ngoDetails?.organizationName || ngo.name}
                        </p>
                        <p className="text-body-sm text-on-surface-variant">
                          NGO • Reg: {ngo.ngoDetails?.registrationNumber}
                        </p>
                      </div>
                      <Link
                        to="/admin/verifications"
                        className="px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm"
                      >
                        Review
                      </Link>
                    </div>
                  ))}
                  {verifications.restaurants.slice(0, 2).map((rest) => (
                    <div key={rest._id} className="py-gutter-sm flex items-center justify-between">
                      <div>
                        <p className="font-title text-title-sm text-on-surface">
                          {rest.restaurantName}
                        </p>
                        <p className="text-body-sm text-on-surface-variant">
                          Restaurant • FSSAI: {rest.foodSafetyLicenseNumber}
                        </p>
                      </div>
                      <Link
                        to="/admin/verifications"
                        className="px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm"
                      >
                        Review
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-lg text-on-surface">Recent Complaints</h2>
                <Link
                  to="/admin/complaints"
                  className="font-label text-label-md text-primary hover:underline"
                >
                  Manage
                </Link>
              </div>
              {complaints.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">No complaints filed yet.</p>
              ) : (
                <div className="divide-y divide-outline-variant">
                  {complaints.map((cmp) => (
                    <div key={cmp._id} className="py-gutter-sm flex items-center justify-between">
                      <div>
                        <p className="font-title text-title-sm text-on-surface capitalize">
                          {cmp.category.replace(/_/g, ' ')}
                        </p>
                        <p className="text-body-sm text-on-surface-variant">
                          Reported by {cmp.reportedBy?.name || 'User'}
                        </p>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-surface-container font-label text-label-sm capitalize">
                        {cmp.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Collected Food Units (Real Completed Transactions) */}
          <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-lg text-on-surface">
                Collected Surplus Food by Unit (Completed Transactions Only)
              </h2>
              <Link
                to="/admin/analytics"
                className="font-label text-label-md text-primary hover:underline"
              >
                Full Analytics
              </Link>
            </div>
            {unitEntries.length === 0 ? (
              <p className="text-body-sm text-on-surface-variant">
                No completed pickups recorded yet.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md">
                {unitEntries.map(([unit, qty]) => (
                  <div
                    key={unit}
                    className="p-gutter-md rounded-lg bg-surface-container-low border border-outline-variant"
                  >
                    <span className="text-body-sm text-on-surface-variant capitalize">{unit}</span>
                    <p className="font-headline text-headline-md text-primary tabular-nums">{qty}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Platform Activity & Audit Feed */}
          <section className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-lg text-on-surface">
                Platform Activity &amp; Audit Logs
              </h2>
              <span className="text-label-sm text-on-surface-variant">
                Recent food listing, complaint, and violation events
              </span>
            </div>
            <DataTable
              data={activityLogs}
              keyField="timestamp"
              emptyText="No recent platform activity logs recorded."
              columns={[
                {
                  key: 'action',
                  label: 'Event',
                  render: (row) => <StatusBadge status={row.action || row.type || 'open'} />,
                },
                {
                  key: 'title',
                  label: 'Entity',
                  render: (row) => <span className="font-medium text-on-surface">{row.title}</span>,
                },
                {
                  key: 'detail',
                  label: 'Summary',
                },
                {
                  key: 'actorRole',
                  label: 'Role',
                  render: (row) => (
                    <span className="capitalize text-on-surface-variant">
                      {row.actorRole || 'system'}
                    </span>
                  ),
                },
                {
                  key: 'timestamp',
                  label: 'Timestamp',
                  sortable: true,
                  render: (row) => (
                    <span className="text-body-sm text-on-surface-variant">
                      {formatDateTime(row.timestamp)}
                    </span>
                  ),
                },
              ]}
            />
          </section>
        </>
      )}
    </PortalLayout>
  );
};

export default AdminDashboardPage;
