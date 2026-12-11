import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import { useAuth } from '../../context/AuthContext';
import ngoService from '../../services/ngoService';
import foodService from '../../services/foodService';
import donationService from '../../services/donationService';
import { extractErrorMessage } from '../../services/api';
import { formatTime } from '../../utils/formatters';

export const NgoDashboardPage = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [opportunities, setOpportunities] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dashRes, donListRes, reqRes] = await Promise.all([
        ngoService.getDashboard(),
        foodService.getDonations({ limit: 4 }),
        donationService.getMyRequests({ limit: 10 }),
      ]);
      setStats(dashRes.data);
      setOpportunities(donListRes.data?.listings || []);
      setMyRequests(reqRes.data?.requests || []);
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
    ['accepted', 'ready_for_pickup'].includes(r.status)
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

      {user?.verificationStatus !== 'verified' && (
        <div className="bg-warning-container border border-accent text-on-warning-container rounded-lg p-gutter-md text-body-md font-medium">
          Your NGO verification status is currently <strong>{user?.verificationStatus}</strong>.
          Only admin-verified NGOs and orphanages can submit donation requests.
        </div>
      )}

      {loading ? (
        <LoadingSpinner label="Loading NGO portal..." />
      ) : (
        <>
          {/* KPI Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <article className="bg-donation-highlight border border-primary rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-donation-highlight">
                Available Nearby Donations
              </span>
              <p className="font-headline text-headline-md text-on-donation-highlight mt-gutter-xs tabular-nums">
                {stats?.availableDonationsNearby ?? 0}
              </p>
              <span className="text-label-sm text-on-donation-highlight font-label">
                Within 25 km
              </span>
            </article>
            <article className="bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-surface-variant">Active / Pending Requests</span>
              <p className="font-headline text-headline-md text-on-surface mt-gutter-xs tabular-nums">
                {stats?.pendingRequests ?? 0}
              </p>
              <span className="text-label-sm text-on-warning-container font-label">
                Awaiting approval or pickup
              </span>
            </article>
            <article className="bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-surface-variant">Accepted Donations</span>
              <p className="font-headline text-headline-md text-on-surface mt-gutter-xs tabular-nums">
                {acceptedCount}
              </p>
              <span className="text-label-sm text-primary font-label">
                {upcomingPickups.length} ready for pickup
              </span>
            </article>
            <article className="bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-surface-variant">Completed Collections</span>
              <p className="font-headline text-headline-md text-on-surface mt-gutter-xs tabular-nums">
                {stats?.completedCollections ?? 0}
              </p>
              <span className="text-label-sm text-on-surface-variant">
                {stats?.beneficiariesServed ?? 0} beneficiaries served
              </span>
            </article>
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
        </>
      )}
    </PortalLayout>
  );
};

export default NgoDashboardPage;
