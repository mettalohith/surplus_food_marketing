import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PortalLayout from '../../layouts/PortalLayout';
import ErrorBanner from '../../components/ErrorBanner';
import { StatCard, DashboardSkeleton, StatusBadge } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import ngoService from '../../services/ngoService';
import foodService from '../../services/foodService';
import donationService from '../../services/donationService';
import activityService from '../../services/activityService';
import ActivityTimeline from '../../components/ActivityTimeline';
import { extractErrorMessage } from '../../services/api';
import { formatTime } from '../../utils/formatters';

export const NgoDashboardPage = () => {
  const { user, demoMode } = useAuth();
  const isNgoEnabled =
    user?.verificationStatus === 'verified' ||
    (user?.verificationStatus === 'demo_verified' && demoMode);
  const [stats, setStats] = useState(null);
  const [opportunities, setOpportunities] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, donListRes, reqRes, actRes] = await Promise.all([
        ngoService.getDashboard(),
        foodService.getDonations({ limit: 4 }),
        donationService.getMyRequests({ limit: 10 }),
        activityService.getTimeline({ scope: 'ngo', limit: 10 }).catch(() => ({ data: { activities: [] } })),
      ]);
      setStats(dashRes.data);
      setOpportunities(donListRes.data?.listings || []);
      setMyRequests(reqRes.data?.requests || []);
      setActivities(actRes.data?.activities || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load NGO dashboard.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const upcomingPickups = myRequests.filter((r) =>
    ['accepted', 'ready_for_pickup', 'handed_over'].includes(r.status)
  );
  const acceptedCount = myRequests.filter((r) => r.status === 'accepted').length;

  return (
    <PortalLayout
      portalType="ngo"
      title="NGO Dashboard"
      headerRight={
        <Link
          to="/ngo/find-food"
          className="bg-primary text-on-primary px-gutter-md py-2 rounded font-label text-label-md hover:bg-on-primary-container"
        >
          Find Free Food
        </Link>
      }
    >
      <ErrorBanner message={error} onRetry={loadDashboard} />

      {user?.verificationStatus === 'demo_verified' && demoMode && (
        <div className="bg-success-container/70 border border-primary/30 text-on-success-container rounded-lg p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-title-lg text-primary" aria-hidden="true">
              check_circle
            </span>
            <span className="text-body-md font-medium">
              Demo Mode: Your NGO account is enabled for prototype testing. You can browse free
              donations and submit pickup requests.
            </span>
          </div>
          <div className="flex items-center gap-2">
            {user?.isDemo && <StatusBadge status="demo" label="DEMO" icon="science" />}
            <StatusBadge status="demo_verified" icon="check_circle" />
          </div>
        </div>
      )}

      {!isNgoEnabled && (
        <div className="bg-warning-container border border-accent text-on-warning-container rounded-lg p-gutter-md text-body-md font-medium">
          Your NGO verification status is currently <strong>{user?.verificationStatus}</strong>.
          Only admin-verified NGOs and orphanages can submit donation requests.
        </div>
      )}

      {loading ? (
        <DashboardSkeleton />
      ) : (
        <>
          {/* 6 Live NGO KPI Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-gutter-md">
            <StatCard
              variant="sage"
              icon="volunteer_activism"
              label="Available Donations"
              value={stats?.availableDonations ?? stats?.availableDonationsNearby ?? 0}
              hint={`${stats?.availableDonationsNearby ?? 0} within 25km`}
            />
            <StatCard
              variant="amber"
              icon="pending_actions"
              label="Pending Requests"
              value={stats?.pendingRequests ?? 0}
              hint="Awaiting restaurant review"
            />
            <StatCard
              icon="task_alt"
              label="Approved Donations"
              value={stats?.approvedRequests ?? acceptedCount}
              hint={`${upcomingPickups.length} active pickups`}
            />
            <StatCard
              variant="forest"
              icon="inventory_2"
              label="Completed Pickups"
              value={stats?.completedCollections ?? 0}
              hint={`${stats?.totalUnitsCollected ?? 0} packs collected`}
            />
            <StatCard
              icon="diversity_1"
              label="Total Meals Received"
              value={stats?.beneficiariesServed ?? 0}
              hint="People fed from rescues"
            />
            <StatCard
              variant="sage"
              icon="eco"
              label="Food Rescued (kg)"
              value={stats?.foodRescuedKg ?? 0}
              hint="Estimated rescued weight"
            />
          </section>

          {/* Recent Donation Opportunities & Upcoming Pickups */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-lg text-on-surface">
                  Recent Donation Opportunities
                </h2>
                <Link
                  to="/ngo/find-food"
                  className="font-label text-label-md text-primary hover:underline"
                >
                  Browse all
                </Link>
              </div>
              {opportunities.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">
                  No free donations are currently listed nearby.
                </p>
              ) : (
                <div className="flex flex-col gap-gutter-sm">
                  {opportunities.map((item) => (
                    <div
                      key={item._id}
                      className="p-gutter-md rounded-lg bg-donation-highlight border border-outline-variant flex items-center justify-between gap-gutter-sm"
                    >
                      <div>
                        <h3 className="font-headline text-title-md text-on-donation-highlight">
                          {item.foodName} ({item.quantityAvailable} {item.quantityUnit})
                        </h3>
                        <p className="text-body-sm text-on-donation-highlight">
                          {item.restaurantId?.restaurantName} • By {formatTime(item.pickupDeadline)}
                        </p>
                      </div>
                      <Link
                        to={`/ngo/donations/${item._id}`}
                        className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-sm shrink-0"
                      >
                        Request
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-lg text-on-surface">Upcoming Pickups</h2>
                <Link
                  to="/ngo/requests"
                  className="font-label text-label-md text-primary hover:underline"
                >
                  All requests
                </Link>
              </div>
              {upcomingPickups.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">
                  No accepted or ready-for-pickup donations yet.
                </p>
              ) : (
                <div className="flex flex-col gap-gutter-sm">
                  {upcomingPickups.slice(0, 3).map((don) => (
                    <div
                      key={don._id}
                      className="p-gutter-md rounded-lg border border-primary bg-surface-container-low flex flex-col gap-gutter-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-mono-md font-semibold text-on-surface">
                          {don.donationId}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-info-container text-on-info-container font-label text-label-sm capitalize">
                          {don.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <p className="font-title text-title-md text-on-surface">
                        {don.restaurantId?.restaurantName} — {don.requestedQuantity}{' '}
                        {don.foodListingId?.quantityUnit || 'units'} of{' '}
                        {don.foodListingId?.foodName}
                      </p>
                      <p className="text-body-sm text-on-surface-variant">
                        OTP: <strong className="font-mono text-primary">{don.pickupCode}</strong>
                      </p>
                      <Link
                        to={`/ngo/pickup/${don._id}`}
                        className="self-start mt-1 px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-sm"
                      >
                        Open Pickup QR &amp; Pass
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg">
            <ActivityTimeline items={activities} title="Recent NGO Donation & Collection Timeline" />
          </section>
        </>
      )}
    </PortalLayout>
  );
};

export default NgoDashboardPage;
