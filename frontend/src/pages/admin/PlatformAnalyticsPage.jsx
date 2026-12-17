import { useCallback, useEffect, useState } from 'react';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import adminService from '../../services/adminService';
import { extractErrorMessage } from '../../services/api';
import { formatCurrency } from '../../utils/formatters';

export const PlatformAnalyticsPage = () => {
  const [analytics, setAnalytics] = useState(null);
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [anaRes, dashRes] = await Promise.all([
        adminService.getAnalytics(),
        adminService.getDashboard(),
      ]);
      setAnalytics(anaRes.data);
      setDashboard(dashRes.data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load platform analytics.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const discListed = analytics?.listedVsCollected?.discounted?.totalListedUnits || 0;
  const discCollected = analytics?.listedVsCollected?.discounted?.totalCompletedUnits || 0;
  const discRate = discListed > 0 ? ((discCollected / discListed) * 100).toFixed(1) : '0.0';

  const donListed = analytics?.listedVsCollected?.donation?.totalListedUnits || 0;
  const donCollected = analytics?.listedVsCollected?.donation?.totalCompletedUnits || 0;
  const donRate = donListed > 0 ? ((donCollected / donListed) * 100).toFixed(1) : '0.0';

  const unitEntries = Object.entries(analytics?.completedFoodByUnit || {});

  return (
    <PortalLayout
      portalType="admin"
      title="Platform Analytics (Actuals)"
      headerRight={
        <span className="text-body-sm text-on-surface-variant">
          Calculated from completed transactions
        </span>
      }
    >
      <ErrorBanner message={error} onRetry={loadAnalytics} />

      {loading ? (
        <LoadingSpinner label="Computing analytics from MongoDB..." />
      ) : (
        <>
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <article className="bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-surface-variant">Food Sold (Collected)</span>
              <p className="font-headline text-headline-md text-on-surface mt-gutter-xs tabular-nums">
                {analytics?.completedOrders?.itemsSoldCount ?? 0} units
              </p>
              <span className="text-label-sm text-on-surface-variant">
                From {analytics?.completedOrders?.count ?? 0} completed orders
              </span>
            </article>

            <article className="bg-donation-highlight border border-primary rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-donation-highlight">
                Food Donated (Collected)
              </span>
              <p className="font-headline text-headline-md text-on-donation-highlight mt-gutter-xs tabular-nums">
                {analytics?.completedDonations?.donatedUnitsCount ?? 0} units
              </p>
              <span className="text-label-sm text-on-donation-highlight">
                {analytics?.completedDonations?.beneficiariesServed ?? 0} beneficiaries served
              </span>
            </article>

            <article className="bg-discount-highlight border border-accent rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-discount-highlight">Customer Savings</span>
              <p className="font-headline text-headline-md text-on-discount-highlight mt-gutter-xs tabular-nums">
                {formatCurrency(analytics?.customerSavings ?? 0)}
              </p>
              <span className="text-label-sm text-on-discount-highlight">
                Revenue recovered: {formatCurrency(analytics?.completedOrders?.revenueRecovered ?? 0)}
              </span>
            </article>

            <article className="bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm">
              <span className="text-body-sm text-on-surface-variant">Verified Partners &amp; Meals</span>
              <p className="font-headline text-headline-md text-on-surface mt-gutter-xs tabular-nums">
                {analytics?.partnerActivity?.activeRestaurants ?? dashboard?.activeRestaurants ?? 0} /{' '}
                {analytics?.partnerActivity?.activeNgos ?? dashboard?.activeNgos ?? 0}
              </p>
              <span className="text-label-sm text-on-surface-variant">
                Est. {analytics?.estimatedMealsServed ?? 0} meals • {analytics?.foodRescuedKg ?? 0} kg
              </span>
            </article>
          </section>

          {/* Visual Analytics Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-headline text-title-lg text-on-surface">
                Donations &amp; Food Rescued by Location
              </h2>
              {!(analytics?.donationsByLocation || []).length ? (
                <p className="text-body-sm text-on-surface-variant">
                  Location breakdown will appear as donation requests complete.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {analytics.donationsByLocation.map((loc) => {
                    const maxUnits = Math.max(
                      1,
                      ...analytics.donationsByLocation.map((x) => x.totalUnits || 0)
                    );
                    const widthPct = Math.max(8, Math.round(((loc.totalUnits || 0) / maxUnits) * 100));
                    return (
                      <div key={loc.location} className="flex flex-col gap-1">
                        <div className="flex justify-between text-body-sm">
                          <span className="font-medium text-on-surface">{loc.location}</span>
                          <span className="text-on-surface-variant tabular-nums">
                            {loc.totalUnits} packs ({loc.completedRequests}/{loc.totalRequests} completed)
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-surface-container-low overflow-hidden">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-headline text-title-lg text-on-surface">
                Rescue Activity Timeline (Orders &amp; Donations)
              </h2>
              {!(analytics?.timeline || []).length ? (
                <p className="text-body-sm text-on-surface-variant">
                  No completed transactions recorded in timeline yet.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {analytics.timeline.map((row) => {
                    const maxEvents = Math.max(
                      1,
                      ...analytics.timeline.map((t) => (t.orders || 0) + (t.donations || 0))
                    );
                    const orderPct = Math.round(((row.orders || 0) / maxEvents) * 100);
                    const donPct = Math.round(((row.donations || 0) / maxEvents) * 100);
                    return (
                      <div key={row.date} className="flex flex-col gap-1">
                        <div className="flex justify-between text-label-sm">
                          <span className="font-mono text-on-surface">{row.date}</span>
                          <span className="text-on-surface-variant tabular-nums">
                            {row.orders} orders • {row.donations} donations ({row.donatedUnits} packs)
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-surface-container-low overflow-hidden flex">
                          <div className="h-full bg-accent" style={{ width: `${orderPct}%` }} />
                          <div className="h-full bg-primary" style={{ width: `${donPct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-headline text-title-lg text-on-surface">
              Listed Food vs. Actually Collected Food
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                      Channel
                    </th>
                    <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                      Total Listed Units
                    </th>
                    <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                      Actually Collected Units
                    </th>
                    <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                      Completed Pickups
                    </th>
                    <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                      Collection Rate
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant text-body-md tabular-nums">
                  <tr>
                    <td className="px-gutter-md py-3 font-semibold text-on-surface">
                      Discounted Food Marketplace
                    </td>
                    <td className="px-gutter-md py-3">{discListed}</td>
                    <td className="px-gutter-md py-3 font-semibold text-primary">{discCollected}</td>
                    <td className="px-gutter-md py-3">
                      {analytics?.completedOrders?.count ?? 0} orders
                    </td>
                    <td className="px-gutter-md py-3">{discRate}%</td>
                  </tr>
                  <tr>
                    <td className="px-gutter-md py-3 font-semibold text-on-surface">
                      Free Food Donation Marketplace
                    </td>
                    <td className="px-gutter-md py-3">{donListed}</td>
                    <td className="px-gutter-md py-3 font-semibold text-primary">{donCollected}</td>
                    <td className="px-gutter-md py-3">
                      {analytics?.completedDonations?.count ?? 0} donations
                    </td>
                    <td className="px-gutter-md py-3">{donRate}%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {unitEntries.length > 0 && (
            <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-headline text-title-lg text-on-surface">
                Completed Food Collected by Unit (Units Kept Separate)
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md">
                {unitEntries.map(([unit, qty]) => (
                  <div
                    key={unit}
                    className="p-gutter-md rounded bg-surface-container-low border border-outline-variant"
                  >
                    <span className="text-body-sm text-on-surface-variant capitalize">{unit}</span>
                    <p className="font-headline text-headline-sm text-on-surface tabular-nums">
                      {qty}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </PortalLayout>
  );
};

export default PlatformAnalyticsPage;
