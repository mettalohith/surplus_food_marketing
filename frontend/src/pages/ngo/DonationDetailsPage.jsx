import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useLocationContext } from '../../context/LocationContext';
import locationService from '../../services/locationService';
import foodService from '../../services/foodService';
import donationService from '../../services/donationService';
import marketplacePlusService from '../../services/marketplacePlusService';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import ReportIssueModal from '../../components/ReportIssueModal';
import { StatusBadge } from '../../components/ui';
import { extractErrorMessage, resolveAssetUrl } from '../../services/api';
import {
  FALLBACK_FOOD_IMAGE,
  formatDateTime,
  formatTimeAgo,
  getListingTemporalState,
  toLocalDateTimeInputValue,
} from '../../utils/formatters';

export const DonationDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, demoMode } = useAuth();
  const isNgoEnabled =
    user?.verificationStatus === 'verified' ||
    (user?.verificationStatus === 'demo_verified' && demoMode);
  const { showToast } = useToast();
  const { currentCoords, detectLiveLocation } = useLocationContext();

  const [listing, setListing] = useState(null);
  const [routeEta, setRouteEta] = useState(null);
  const [slots, setSlots] = useState([]);
  const [selectedSlotId, setSelectedSlotId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const [form, setForm] = useState({
    requestedQuantity: 10,
    numberOfBeneficiaries: 10,
    pickupPreference: 'ngo_pickup',
    requestedPickupTime: toLocalDateTimeInputValue(new Date(Date.now() + 60 * 60 * 1000)),
    contactPerson: user?.ngoDetails?.contactPerson || user?.name || '',
    contactPhone: user?.phone || '',
    specialInstructions: '',
  });

  const loadListing = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await foodService.getById(id);
      const item = res.data?.listing;
      setListing(item);
      if (item) {
        const defaultQty = Math.min(item.quantityAvailable || 1, 10);
        setForm((p) => ({
          ...p,
          requestedQuantity: defaultQty,
          numberOfBeneficiaries: defaultQty,
        }));
        if (item.restaurantId?._id) {
          marketplacePlusService
            .getRestaurantPickupSlots(item.restaurantId._id)
            .then((sRes) => {
              const available = (sRes.data?.slots || []).filter((s) => s.bookedCount < s.maxCapacity);
              setSlots(available);
            })
            .catch(() => {});
        }
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load donation listing details.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadListing();
  }, [loadListing]);

  useEffect(() => {
    const destCoords = listing?.location?.coordinates || listing?.restaurantId?.location?.coordinates;
    if (!Array.isArray(currentCoords) || !Array.isArray(destCoords)) {
      setRouteEta(null);
      return;
    }
    locationService.getRouteEstimate(currentCoords, destCoords).then(setRouteEta);
  }, [currentCoords, listing]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const idempotencyKey = `don-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await donationService.requestDonation({
        foodListingId: listing._id,
        requestedQuantity: Number(form.requestedQuantity),
        numberOfBeneficiaries: Number(form.numberOfBeneficiaries),
        pickupPreference: form.pickupPreference,
        requestedPickupTime: form.requestedPickupTime
          ? new Date(form.requestedPickupTime).toISOString()
          : undefined,
        ...(selectedSlotId ? { pickupSlotId: selectedSlotId } : {}),
        contactPerson: form.contactPerson,
        contactPhone: form.contactPhone,
        specialInstructions: form.specialInstructions,
        idempotencyKey,
      });

      showToast('Donation request submitted to restaurant!', 'success');
      navigate(`/ngo/pickup/${res.data?.donationRequest?._id}`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to submit donation request.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-background text-on-background font-body min-h-screen flex flex-col">
      <header className="bg-surface border-b border-outline-variant h-16 px-gutter-md lg:px-gutter-lg flex items-center gap-gutter-sm">
        <Link
          to="/ngo/find-food"
          aria-label="Back to Find Free Food"
          className="w-10 h-10 rounded-full border border-outline-variant flex items-center justify-center text-on-surface hover:bg-surface-container"
        >
          <span className="material-symbols-outlined">arrow_back</span>
        </Link>
        <h1 className="font-headline text-title-lg text-on-surface">Donation Details</h1>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md lg:px-gutter-lg py-gutter-lg">
        {loading ? (
          <LoadingSpinner label="Loading donation details..." />
        ) : !listing ? (
          <ErrorBanner message={error || 'Donation listing not found.'} onRetry={loadListing} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
            <div className="lg:col-span-7 flex flex-col gap-gutter-md">
              <div className="relative rounded-xl overflow-hidden border border-outline-variant bg-surface">
                <img
                  src={resolveAssetUrl(listing.foodImage, FALLBACK_FOOD_IMAGE)}
                  onError={(e) => {
                    e.currentTarget.src = FALLBACK_FOOD_IMAGE;
                  }}
                  alt={listing.foodName}
                  className="w-full h-80 object-cover"
                />
                <span className="absolute top-4 left-4 bg-donation-highlight text-on-donation-highlight px-3 py-1 rounded-full font-label text-label-md">
                  FREE DONATION
                </span>
              </div>

              <div className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="font-headline text-headline-md text-on-surface">
                    {listing.foodName} ({listing.quantityAvailable} {listing.quantityUnit})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setReportOpen(true)}
                    className="inline-flex items-center gap-1 text-label-sm font-label text-error hover:underline"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">flag</span>
                    <span>Report Issue</span>
                  </button>
                </div>
                <p className="text-body-md text-on-surface-variant">
                  Offered by{' '}
                  <strong className="text-on-surface">
                    {listing.restaurantId?.restaurantName}
                  </strong>{' '}
                  • {listing.restaurantId?.address}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-body-sm">
                  {routeEta ? (
                    <span className="px-2.5 py-1 rounded bg-primary-container/40 text-primary font-label text-label-sm">
                      Live OSRM Route: {routeEta.distanceKm} km (~{routeEta.durationMinutes} mins drive)
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={detectLiveLocation}
                      className="text-label-sm font-label text-primary hover:underline"
                    >
                      Detect my live GPS for real-time distance &amp; travel ETA
                    </button>
                  )}
                </div>
                <p className="text-body-md text-on-surface-variant">{listing.description}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm text-body-sm">
                  <div className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant">
                    <span className="text-on-surface-variant block">
                      Prepared At{' '}
                      <span className="text-[11px]">
                        {listing.isDemo ? '(Simulated Demo Data)' : '(Self-reported)'}
                      </span>
                    </span>
                    <strong className="text-on-surface">
                      {formatDateTime(listing.preparedAt || listing.preparationDateTime)}
                    </strong>
                  </div>
                  <div className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant">
                    <span className="text-on-surface-variant block">
                      Listed At{' '}
                      <span className="text-[11px]">
                        ({formatTimeAgo(listing.listedAt || listing.createdAt) || 'Server-recorded UTC'})
                      </span>
                    </span>
                    <strong className="text-on-surface">
                      {formatDateTime(listing.listedAt || listing.createdAt)}
                    </strong>
                  </div>
                  <div className="p-gutter-sm rounded bg-warning-container border border-accent/40">
                    <span className="text-on-warning-container block">
                      Safe Pickup Deadline ({getListingTemporalState(listing).countdownText})
                    </span>
                    <strong className="text-on-warning-container">
                      {formatDateTime(listing.expiresAt || listing.pickupDeadline)}
                    </strong>
                  </div>
                  <div className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant">
                    <span className="text-on-surface-variant block">Best Before &amp; Storage</span>
                    <strong className="text-on-surface block">
                      {formatDateTime(listing.bestBefore || listing.pickupDeadline)}
                    </strong>
                    <span className="text-label-sm text-on-surface-variant">
                      {listing.storageInstructions || 'Food-grade containers'}
                    </span>
                  </div>
                  <div className="p-gutter-sm rounded bg-surface-container-low border border-outline-variant sm:col-span-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-on-surface-variant block">Allergens</span>
                      <strong className="text-on-surface">
                        {listing.allergens?.length ? listing.allergens.join(', ') : 'None declared'}
                      </strong>
                    </div>
                    <StatusBadge
                      status={listing.restaurantId?.verificationStatus || 'verified'}
                      label={
                        listing.restaurantId?.verificationStatus === 'demo_verified'
                          ? 'Demo Verified (Prototype)'
                          : 'FSSAI Reviewed Kitchen'
                      }
                      icon={
                        listing.restaurantId?.verificationStatus === 'demo_verified'
                          ? 'check_circle'
                          : 'verified'
                      }
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Request Form */}
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-5 bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md shadow-sm"
            >
              <h2 className="font-headline text-title-lg text-on-surface">
                Request This Donation (Split Allocation Supported)
              </h2>
              <p className="text-body-sm text-on-surface-variant">
                Available: <strong>{listing.quantityAvailable}</strong> {listing.quantityUnit} •
                Already reserved by NGOs: <strong>{listing.quantityReserved || 0}</strong> •
                Collected: <strong>{listing.quantityCompleted || 0}</strong>
              </p>

              <ErrorBanner message={error} />

              {user?.verificationStatus === 'demo_verified' && demoMode && (
                <div className="bg-success-container/70 border border-primary/30 text-on-success-container rounded p-gutter-sm text-body-sm">
                  Demo Mode: Your NGO account is enabled for prototype testing and can request free donations.
                </div>
              )}

              {!isNgoEnabled && (
                <div className="bg-warning-container text-on-warning-container rounded p-gutter-sm text-body-sm">
                  Your NGO account must be verified by an administrator before submitting requests.
                </div>
              )}

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Quantity Required (Max {listing.quantityAvailable} {listing.quantityUnit})
                </span>
                <input
                  type="number"
                  required
                  min={1}
                  max={listing.quantityAvailable}
                  value={form.requestedQuantity}
                  onChange={(e) => setForm((p) => ({ ...p, requestedQuantity: e.target.value }))}
                  className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md tabular-nums focus:border-primary focus:ring-primary"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Number of Beneficiaries
                </span>
                <input
                  type="number"
                  required
                  min={1}
                  value={form.numberOfBeneficiaries}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, numberOfBeneficiaries: e.target.value }))
                  }
                  className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md tabular-nums focus:border-primary focus:ring-primary"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Pickup Preference
                </span>
                <select
                  value={form.pickupPreference}
                  onChange={(e) => setForm((p) => ({ ...p, pickupPreference: e.target.value }))}
                  className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md focus:border-primary focus:ring-primary"
                >
                  <option value="ngo_pickup">NGO Self-Pickup at Restaurant</option>
                  <option value="restaurant_dropoff">Request Restaurant Drop-off</option>
                  <option value="flexible">Flexible</option>
                </select>
              </label>

              {slots.length > 0 && (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">
                    Smart Pickup Slot (Optional)
                  </span>
                  <select
                    value={selectedSlotId}
                    onChange={(e) => setSelectedSlotId(e.target.value)}
                    className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md focus:border-primary focus:ring-primary"
                  >
                    <option value="">Flexible Pickup Window</option>
                    {slots.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.slotLabel} ({s.maxCapacity - s.bookedCount} capacity left)
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Requested Pickup Time
                </span>
                <input
                  type="datetime-local"
                  value={form.requestedPickupTime}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, requestedPickupTime: e.target.value }))
                  }
                  className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-sm focus:border-primary focus:ring-primary"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Contact Person</span>
                  <input
                    type="text"
                    required
                    value={form.contactPerson}
                    onChange={(e) => setForm((p) => ({ ...p, contactPerson: e.target.value }))}
                    className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Contact Phone</span>
                  <input
                    type="tel"
                    required
                    value={form.contactPhone}
                    onChange={(e) => setForm((p) => ({ ...p, contactPhone: e.target.value }))}
                    className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Special Instructions
                </span>
                <textarea
                  rows={2}
                  value={form.specialInstructions}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, specialInstructions: e.target.value }))
                  }
                  placeholder="We will bring insulated food carriers..."
                  className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
                />
              </label>

              <button
                type="submit"
                disabled={submitting || !isNgoEnabled || listing.quantityAvailable <= 0}
                className="w-full bg-primary text-on-primary py-3 rounded font-label text-label-lg hover:bg-on-primary-container transition-colors disabled:opacity-60"
              >
                {submitting ? 'Submitting Request...' : 'Request Donation'}
              </button>
            </form>
          </div>
        )}
      </main>
      {listing && (
        <ReportIssueModal
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          relatedListingId={listing._id}
          title={`Report Donation Listing: ${listing.foodName}`}
        />
      )}
    </div>
  );
};

export default DonationDetailsPage;
