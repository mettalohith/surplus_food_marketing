import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import donationService from '../../services/donationService';
import marketplacePlusService from '../../services/marketplacePlusService';
import { useToast } from '../../context/ToastContext';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import EmptyState from '../../components/EmptyState';
import { extractErrorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/formatters';

export const PickupConfirmationPage = () => {
  const { id } = useParams();
  const { showToast } = useToast();
  const [donation, setDonation] = useState(null);
  const [travelEstimate, setTravelEstimate] = useState(null);
  const [sharingLocation, setSharingLocation] = useState(false);
  const [updatingTracking, setUpdatingTracking] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const loadPass = async () => {
      setLoading(true);
      setError('');
      try {
        if (id) {
          const res = await donationService.getById(id);
          if (active) setDonation(res.data?.donationRequest || null);
        } else {
          const res = await donationService.getMyRequests({ limit: 20 });
          const list = res.data?.requests || [];
          const activeOne =
            list.find((r) => ['ready_for_pickup', 'accepted', 'pending'].includes(r.status)) ||
            list[0] ||
            null;
          if (active) setDonation(activeOne);
        }
      } catch (err) {
        if (active) setError(extractErrorMessage(err, 'Unable to load pickup confirmation pass.'));
      } finally {
        if (active) setLoading(false);
      }
    };
    loadPass();
    const handleTrackingUpdate = async (nextStatus) => {
    if (!donation) return;
    setUpdatingTracking(true);
    try {
      let coordsPayload = null;
      if (sharingLocation && navigator.geolocation) {
        coordsPayload = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve([pos.coords.longitude, pos.coords.latitude]),
            () => resolve(null),
            { timeout: 5000 }
          );
        });
      }

      const res = await marketplacePlusService.updateDonationTracking(donation._id, {
        trackingStatus: nextStatus,
        sharingConsent: sharingLocation && Boolean(coordsPayload),
        coordinates: coordsPayload,
      });
      setDonation(res.data?.donationRequest);
      if (res.data?.travelEstimate) setTravelEstimate(res.data.travelEstimate);
      showToast(`Collection status updated to "${nextStatus.replace('_', ' ')}".`, 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update collection tracking.'), 'error');
    } finally {
      setUpdatingTracking(false);
    }
  };

  return () => {
      active = false;
    };
  }, [id]);

  const handleTrackingUpdate = async (nextStatus) => {
    if (!donation) return;
    setUpdatingTracking(true);
    try {
      let coordsPayload = null;
      if (sharingLocation && navigator.geolocation) {
        coordsPayload = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve([pos.coords.longitude, pos.coords.latitude]),
            () => resolve(null),
            { timeout: 5000 }
          );
        });
      }

      const res = await marketplacePlusService.updateDonationTracking(donation._id, {
        trackingStatus: nextStatus,
        sharingConsent: sharingLocation && Boolean(coordsPayload),
        coordinates: coordsPayload,
      });
      setDonation(res.data?.donationRequest);
      if (res.data?.travelEstimate) setTravelEstimate(res.data.travelEstimate);
      showToast(`Collection status updated to "${nextStatus.replace('_', ' ')}".`, 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update collection tracking.'), 'error');
    } finally {
      setUpdatingTracking(false);
    }
  };

  return (
    <div className="bg-background text-on-background font-body min-h-screen flex flex-col">
      <header className="bg-surface border-b border-outline-variant h-16 px-gutter-md lg:px-gutter-lg flex items-center gap-gutter-sm">
        <Link
          to="/ngo/requests"
          aria-label="Back to Requests"
          className="w-10 h-10 rounded-full border border-outline-variant flex items-center justify-center text-on-surface hover:bg-surface-container"
        >
          <span className="material-symbols-outlined">arrow_back</span>
        </Link>
        <h1 className="font-headline text-title-lg text-on-surface">NGO Pickup Confirmation</h1>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-gutter-md py-gutter-xl">
        {loading ? (
          <LoadingSpinner label="Loading donation pickup pass..." />
        ) : error ? (
          <ErrorBanner message={error} />
        ) : !donation ? (
          <EmptyState
            icon="qr_code_2"
            title="No active donation pass"
            description="Request a free food donation first to generate a pickup QR code and OTP."
            actionLabel="Find Free Food"
            actionTo="/ngo/find-food"
          />
        ) : (
          <section className="bg-surface border border-outline-variant rounded-xl p-gutter-lg sm:p-gutter-xl shadow-sm flex flex-col items-center text-center gap-gutter-lg">
            <span className="px-3 py-1 rounded-full bg-donation-highlight text-on-donation-highlight font-label text-label-md capitalize">
              {donation.status.replace(/_/g, ' ')} • Donation Pass
            </span>

            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                {donation.foodListingId?.foodName} ({donation.requestedQuantity}{' '}
                {donation.foodListingId?.quantityUnit || 'units'})
              </h2>
              <p className="text-body-md text-on-surface-variant mt-gutter-xs">
                Present this QR code or Collection OTP to {donation.restaurantId?.restaurantName} at
                pickup. The restaurant verifies the OTP to mark the collection completed.
              </p>
            </div>

            <div className="w-full bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col sm:flex-row items-center justify-around gap-gutter-lg">
              <div className="p-2 bg-surface border border-outline-variant rounded-md flex items-center justify-center">
                <QRCodeSVG
                  value={JSON.stringify({
                    type: 'donation',
                    donationId: donation.donationId,
                    pickupCode: donation.pickupCode,
                  })}
                  size={120}
                />
              </div>
              <div className="flex flex-col gap-gutter-xs text-center sm:text-left">
                <span className="font-label text-label-md text-on-surface-variant">
                  COLLECTION OTP
                </span>
                <span className="font-mono text-headline-lg text-primary tracking-widest tabular-nums">
                  {donation.pickupCode}
                </span>
                <span className="text-body-sm text-on-surface-variant">
                  Donation ID:{' '}
                  <strong className="font-mono text-on-surface">{donation.donationId}</strong>
                </span>
              </div>
            </div>

            <div className="w-full text-left border border-outline-variant rounded-lg divide-y divide-outline-variant text-body-md">
              <div className="p-gutter-md flex justify-between">
                <span className="text-on-surface-variant">Restaurant</span>
                <strong className="text-on-surface">
                  {donation.restaurantId?.restaurantName}
                </strong>
              </div>
              <div className="p-gutter-md flex justify-between">
                <span className="text-on-surface-variant">Pickup Location</span>
                <span className="text-on-surface text-right">
                  {donation.restaurantId?.address}
                </span>
              </div>
              <div className="p-gutter-md flex justify-between">
                <span className="text-on-surface-variant">Quantity &amp; Beneficiaries</span>
                <strong className="text-on-surface">
                  {donation.requestedQuantity} {donation.foodListingId?.quantityUnit || 'units'} (
                  {donation.numberOfBeneficiaries} people)
                </strong>
              </div>
              {donation.foodListingId?.pickupDeadline && (
                <div className="p-gutter-md flex justify-between">
                  <span className="text-on-surface-variant">Pickup Deadline</span>
                  <strong className="text-on-warning-container">
                    {formatDateTime(donation.foodListingId.pickupDeadline)}
                  </strong>
                </div>
              )}
            </div>

            {/* Live Donation Collection Tracking */}
            {['accepted', 'ready_for_pickup'].includes(donation.status) && (
              <div className="w-full text-left bg-surface-container-low border border-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-headline text-title-md text-on-surface">
                    Live Collection Tracking
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full bg-info-container text-on-info-container font-label text-label-sm capitalize">
                    {donation.trackingStatus?.replace(/_/g, ' ') || 'awaiting ready'}
                  </span>
                </div>

                {travelEstimate && (
                  <p className="text-body-sm text-primary font-medium">
                    Estimated distance: {travelEstimate.distanceKm} km (~
                    {travelEstimate.estimatedMinutes} mins)
                  </p>
                )}

                <label className="inline-flex items-center gap-2 text-body-sm text-on-surface-variant cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sharingLocation}
                    onChange={(e) => setSharingLocation(e.target.checked)}
                    className="rounded text-primary focus:ring-primary"
                  />
                  <span>Share current NGO pickup location (one-time permission-based update)</span>
                </label>

                <div className="flex flex-wrap gap-gutter-sm">
                  <button
                    type="button"
                    disabled={updatingTracking}
                    onClick={() => handleTrackingUpdate('en_route')}
                    className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-on-primary-container disabled:opacity-50"
                  >
                    Mark En Route
                  </button>
                  <button
                    type="button"
                    disabled={updatingTracking}
                    onClick={() => handleTrackingUpdate('arrived')}
                    className="px-gutter-md py-2 rounded border border-primary text-primary font-label text-label-sm hover:bg-primary-container disabled:opacity-50"
                  >
                    Mark Arrived at Restaurant
                  </button>
                  {Array.isArray(donation.restaurantId?.location?.coordinates) && (
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${donation.restaurantId.location.coordinates[1]}&mlon=${donation.restaurantId.location.coordinates[0]}#map=16/${donation.restaurantId.location.coordinates[1]}/${donation.restaurantId.location.coordinates[0]}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-gutter-md py-2 rounded border border-outline-variant text-on-surface font-label text-label-sm hover:bg-surface-container"
                    >
                      View Pickup Map ↗
                    </a>
                  )}
                </div>
              </div>
            )}

            <Link
              to="/ngo/dashboard"
              className="w-full bg-primary text-on-primary py-3 rounded font-label text-label-lg hover:bg-on-primary-container transition-colors"
            >
              Back to NGO Dashboard
            </Link>
          </section>
        )}
      </main>
    </div>
  );
};

export default PickupConfirmationPage;
