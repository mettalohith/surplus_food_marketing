import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import EmptyState from '../../components/EmptyState';
import ConfirmDialog from '../../components/ConfirmDialog';
import donationService from '../../services/donationService';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/formatters';

export const RestaurantDonationsPage = () => {
  const { showToast } = useToast();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [otpTarget, setOtpTarget] = useState(null);
  const [otpInput, setOtpInput] = useState('');
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await donationService.getRestaurantRequests({ limit: 50 });
      setRequests(res.data?.requests || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load incoming donation requests.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleAccept = async (id) => {
    setActionLoading(true);
    try {
      await donationService.accept(id);
      showToast('Donation request accepted!', 'success');
      loadRequests();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to accept donation request.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReady = async (id) => {
    setActionLoading(true);
    try {
      await donationService.markReady(id);
      showToast('Donation marked ready for collection!', 'success');
      loadRequests();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to mark donation ready.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleHandedOver = async (id) => {
    setActionLoading(true);
    try {
      await donationService.markHandedOver(id);
      showToast('Handover confirmed! Waiting for NGO collection confirmation (or enter OTP).', 'success');
      loadRequests();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to confirm handover.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    setActionLoading(true);
    try {
      await donationService.reject(rejectTarget._id, rejectReason || 'Rejected by restaurant');
      showToast('Donation request rejected and quantity released.', 'info');
      setRejectTarget(null);
      setRejectReason('');
      loadRequests();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to reject donation request.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleVerifyPickup = async () => {
    if (!otpTarget || !otpInput.trim()) return;
    setActionLoading(true);
    try {
      await donationService.verifyPickup(otpTarget._id, otpInput.trim());
      showToast('Donation collection verified and completed!', 'success');
      setOtpTarget(null);
      setOtpInput('');
      loadRequests();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Invalid collection OTP.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <PortalLayout
      portalType="restaurant"
      title="Incoming Donation Requests"
      headerRight={
        <Link
          to="/restaurant/add-listing"
          className="bg-primary text-on-primary px-gutter-md py-2 rounded font-label text-label-md hover:bg-on-primary-container"
        >
          + New Free Donation
        </Link>
      }
    >
      <ErrorBanner message={error} onRetry={loadRequests} />

      {loading ? (
        <LoadingSpinner label="Loading donation requests..." />
      ) : requests.length === 0 ? (
        <EmptyState
          icon="volunteer_activism"
          title="No donation requests yet"
          description="Requests from verified NGOs and orphanages for your free donation listings will appear here."
        />
      ) : (
        <div className="flex flex-col gap-gutter-md">
          {requests.map((req) => (
            <article
              key={req._id}
              className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col md:flex-row md:items-center justify-between gap-gutter-md shadow-sm"
            >
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <span className="font-mono text-mono-md font-semibold text-on-surface">
                    {req.donationId}
                  </span>
                  <h2 className="font-headline text-title-lg text-on-surface">
                    {req.ngoId?.ngoDetails?.organizationName || req.ngoId?.name || 'Verified NGO'}
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm capitalize">
                    <span className="material-symbols-outlined text-label-md" aria-hidden="true">
                      verified
                    </span>
                    {req.ngoId?.ngoDetails?.organizationType || 'NGO'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-surface-container font-label text-label-sm capitalize">
                    {req.status.replace(/_/g, ' ')}
                  </span>
                  {req.trackingStatus && (
                    <span className="px-2.5 py-0.5 rounded-full bg-info-container text-on-info-container font-label text-label-sm capitalize">
                      Collection: {req.trackingStatus.replace(/_/g, ' ')}
                    </span>
                  )}
                </div>

                <p className="text-body-md text-on-surface-variant">
                  Requesting{' '}
                  <strong className="text-on-surface">
                    {req.requestedQuantity} {req.foodListingId?.quantityUnit || 'units'}
                  </strong>{' '}
                  of <strong>{req.foodListingId?.foodName}</strong> for{' '}
                  {req.numberOfBeneficiaries} beneficiaries
                </p>

                <p className="text-body-sm text-on-surface-variant">
                  Contact: {req.contactPerson} ({req.contactPhone})
                  {req.requestedPickupTime && ` • Requested Pickup: ${formatDateTime(req.requestedPickupTime)}`}
                </p>
                {req.specialInstructions && (
                  <p className="text-body-sm text-on-surface-variant italic">
                    Note: {req.specialInstructions}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-gutter-sm items-center shrink-0">
                {req.status === 'pending' && (
                  <>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleAccept(req._id)}
                      className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-on-primary-container"
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => setRejectTarget(req)}
                      className="px-gutter-md py-2 rounded border border-error text-error font-label text-label-md hover:bg-error-container"
                    >
                      Reject
                    </button>
                  </>
                )}

                {req.status === 'accepted' && (
                  <>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleReady(req._id)}
                      className="px-gutter-md py-2 rounded border border-primary text-primary font-label text-label-md hover:bg-primary-container"
                    >
                      Mark Ready
                    </button>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleHandedOver(req._id)}
                      className="px-gutter-md py-2 rounded border border-primary-forest text-primary-forest font-label text-label-md hover:bg-surface-container"
                    >
                      Confirm Handover
                    </button>
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => setOtpTarget(req)}
                      className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-md"
                    >
                      Verify OTP
                    </button>
                  </>
                )}

                {['ready_for_pickup', 'handed_over'].includes(req.status) && (
                  <>
                    {req.status === 'ready_for_pickup' && (
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => handleHandedOver(req._id)}
                        className="px-gutter-md py-2 rounded border border-primary-forest text-primary-forest font-label text-label-md hover:bg-surface-container"
                      >
                        Confirm Handover
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => setOtpTarget(req)}
                      className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-on-primary-container"
                    >
                      Verify OTP
                    </button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(otpTarget)}
        title={`Verify Donation Collection (${otpTarget?.donationId})`}
        message="Enter the 6-digit Collection OTP presented by the NGO representative."
        confirmLabel="Confirm Collection"
        loading={actionLoading}
        onCancel={() => {
          setOtpTarget(null);
          setOtpInput('');
        }}
        onConfirm={handleVerifyPickup}
      >
        <input
          type="text"
          value={otpInput}
          onChange={(e) => setOtpInput(e.target.value)}
          placeholder="Enter 6-digit Collection OTP"
          className="rounded border border-outline-variant px-gutter-md py-2 font-mono text-title-md tracking-widest"
        />
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        title={`Reject Donation Request (${rejectTarget?.donationId})?`}
        message="Rejecting restores the requested quantity back to your donation listing."
        confirmLabel="Reject Request"
        destructive
        loading={actionLoading}
        onCancel={() => {
          setRejectTarget(null);
          setRejectReason('');
        }}
        onConfirm={handleReject}
      >
        <input
          type="text"
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder="Optional rejection reason"
          className="rounded border border-outline-variant px-gutter-md py-2 text-body-sm"
        />
      </ConfirmDialog>
    </PortalLayout>
  );
};

export default RestaurantDonationsPage;
