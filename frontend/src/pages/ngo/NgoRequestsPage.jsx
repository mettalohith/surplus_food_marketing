import { useCallback, useEffect, useMemo, useState } from 'react';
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

export const NgoRequestsPage = () => {
  const { showToast } = useToast();
  const [requests, setRequests] = useState([]);
  const [tab, setTab] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await donationService.getMyRequests({ limit: 50 });
      setRequests(res.data?.requests || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load your donation requests.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const filtered = useMemo(() => {
    if (tab === 'all') return requests;
    return requests.filter((r) => r.status === tab);
  }, [requests, tab]);

  const handleCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await donationService.cancel(cancelTarget._id, 'Cancelled by NGO');
      showToast('Donation request cancelled and quantity restored.', 'info');
      setCancelTarget(null);
      loadRequests();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to cancel donation request.'), 'error');
    } finally {
      setCancelling(false);
    }
  };

  const tabs = [
    { id: 'all', label: `All (${requests.length})` },
    { id: 'pending', label: `Pending (${requests.filter((r) => r.status === 'pending').length})` },
    { id: 'accepted', label: `Accepted (${requests.filter((r) => r.status === 'accepted').length})` },
    {
      id: 'ready_for_pickup',
      label: `Ready (${requests.filter((r) => r.status === 'ready_for_pickup').length})`,
    },
    {
      id: 'completed',
      label: `Completed (${requests.filter((r) => r.status === 'completed').length})`,
    },
    { id: 'rejected', label: 'Rejected' },
  ];

  return (
    <PortalLayout portalType="ngo" title="Donation Request Tracking">
      <div className="flex flex-wrap gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-gutter-md py-1.5 rounded-full font-label text-label-md ${
              tab === t.id
                ? 'bg-primary text-on-primary'
                : 'bg-surface border border-outline-variant text-on-surface-variant'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <ErrorBanner message={error} onRetry={loadRequests} />

      {loading ? (
        <LoadingSpinner label="Loading donation requests..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="pending_actions"
          title="No donation requests found"
          description="Find free food donations from verified restaurants and submit a request."
          actionLabel="Find Free Food"
          actionTo="/ngo/find-food"
        />
      ) : (
        <div className="flex flex-col gap-gutter-md">
          {filtered.map((req) => (
            <article
              key={req._id}
              className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md shadow-sm"
            >
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <span className="font-mono text-mono-md font-semibold text-on-surface">
                    {req.donationId}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-surface-container font-label text-label-sm capitalize">
                    {req.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <h2 className="font-headline text-title-lg text-on-surface">
                  {req.foodListingId?.foodName} — {req.requestedQuantity}{' '}
                  {req.foodListingId?.quantityUnit || 'units'}
                </h2>
                <p className="text-body-sm text-on-surface-variant">
                  {req.restaurantId?.restaurantName} • {req.numberOfBeneficiaries} beneficiaries •
                  Requested {formatDateTime(req.createdAt)}
                </p>
                {['accepted', 'ready_for_pickup'].includes(req.status) && (
                  <p className="text-body-sm text-primary font-medium">
                    Collection OTP: <span className="font-mono">{req.pickupCode}</span>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-gutter-sm">
                <Link
                  to={`/ngo/pickup/${req._id}`}
                  className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-on-primary-container"
                >
                  Pickup Pass
                </Link>
                {['pending', 'accepted'].includes(req.status) && (
                  <button
                    type="button"
                    onClick={() => setCancelTarget(req)}
                    className="px-gutter-md py-2 rounded border border-error text-error font-label text-label-sm hover:bg-error-container"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title={`Cancel Donation Request ${cancelTarget?.donationId}?`}
        message="This releases the reserved food quantity back to other verified NGOs."
        confirmLabel="Cancel Request"
        destructive
        loading={cancelling}
        onCancel={() => setCancelTarget(null)}
        onConfirm={handleCancel}
      />
    </PortalLayout>
  );
};

export default NgoRequestsPage;
