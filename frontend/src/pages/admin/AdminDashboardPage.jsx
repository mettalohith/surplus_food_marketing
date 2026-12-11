import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import adminService from '../../services/adminService';
import { extractErrorMessage } from '../../services/api';

export const AdminDashboardPage = () => {
  const [stats, setStats] = useState(null);
  const [verifications, setVerifications] = useState({ restaurants: [], ngos: [] });
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, verRes, cmpRes] = await Promise.all([
        adminService.getDashboard(),
        adminService.getVerifications({ status: 'pending' }),
        adminService.getComplaints({ limit: 4 }),
      ]);
      setStats(dashRes.data);
      setVerifications(verRes.data || { restaurants: [], ngos: [] });
      setComplaints(cmpRes.data?.complaints || []);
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
        <LoadingSpinner label="Loading platform overview..." />
      ) : (
        <>
          {/* 6 Summary Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-gutter-md">
            <article className="bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-surface-variant">Total Users</span>
              <p className="font-headline text-headline-md text-on-surface mt-gutter-xs tabular-nums">
                {stats?.totalUsers ?? stats?.totalCustomers ?? 0}
              </p>
            </article>
            <article className="bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-surface-variant">Verified Restaurants</span>
              <p className="font-headline text-headline-md text-on-surface mt-gutter-xs tabular-nums">
                {stats?.verifiedRestaurants ?? 0}
              </p>
            </article>
            <article className="bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-surface-variant">Verified NGOs</span>
              <p className="font-headline text-headline-md text-on-surface mt-gutter-xs tabular-nums">
                {stats?.verifiedNgos ?? 0}
              </p>
            </article>
            <article className="bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-surface-variant">Active Listings</span>
              <p className="font-headline text-headline-md text-primary mt-gutter-xs tabular-nums">
                {stats?.activeListings ?? 0}
              </p>
            </article>
            <article className="bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-surface-variant">Completed Orders</span>
              <p className="font-headline text-headline-md text-on-surface mt-gutter-xs tabular-nums">
                {stats?.completedOrders ?? 0}
              </p>
            </article>
            <article className="bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-surface-variant">Completed Donations</span>
              <p className="font-headline text-headline-md text-primary mt-gutter-xs tabular-nums">
                {stats?.completedDonations ?? 0}
              </p>
            </article>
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
        </>
      )}
    </PortalLayout>
  );
};

export default AdminDashboardPage;
