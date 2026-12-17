import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import PortalLayout from '../../layouts/PortalLayout';
import ErrorBanner from '../../components/ErrorBanner';
import EmptyState from '../../components/EmptyState';
import ConfirmDialog from '../../components/ConfirmDialog';
import ReportIssueModal from '../../components/ReportIssueModal';
import ActivityTimeline from '../../components/ActivityTimeline';
import { Modal, Tabs, StatusBadge, TableSkeleton } from '../../components/ui';
import donationService from '../../services/donationService';
import activityService from '../../services/activityService';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/formatters';

export const NgoRequestsPage = ({ mode = 'all' }) => {
  const { showToast } = useToast();
  const [requests, setRequests] = useState([]);
  const [tab, setTab] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [confirmingId, setConfirmingId] = useState('');
  const [reportTarget, setReportTarget] = useState(null);
  const [timelineTarget, setTimelineTarget] = useState(null);
  const [timelineItems, setTimelineItems] = useState([]);
  const [timelineLoading, setTimelineLoading] = useState(false);

  const openDonationTimeline = async (req) => {
    setTimelineTarget(req);
    setTimelineLoading(true);
    try {
      const res = await activityService.getTimeline({ entityType: 'donation', entityId: req._id });
      setTimelineItems(res.data?.activities || []);
    } catch {
      setTimelineItems([]);
    } finally {
      setTimelineLoading(false);
    }
  };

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

  const modeFiltered = useMemo(() => {
    if (mode === 'approved') {
      return requests.filter((r) => ['accepted', 'ready_for_pickup', 'handed_over'].includes(r.status));
    }
    if (mode === 'schedule') {
      return requests.filter((r) => ['pending', 'accepted', 'ready_for_pickup', 'handed_over'].includes(r.status));
    }
    if (mode === 'history') {
      return requests.filter((r) => ['completed', 'rejected', 'cancelled', 'expired'].includes(r.status));
    }
    return requests;
  }, [requests, mode]);

  const filtered = useMemo(() => {
    if (tab === 'all') return modeFiltered;
    return modeFiltered.filter((r) => r.status === tab);
  }, [modeFiltered, tab]);

  const handleConfirmCollection = async (reqId) => {
    setConfirmingId(reqId);
    try {
      await donationService.confirmCollection(reqId);
      showToast('Collection confirmed and donation completed!', 'success');
      loadRequests();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to confirm collection.'), 'error');
    } finally {
      setConfirmingId('');
    }
  };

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

  const pageTitles = {
    all: 'My Donation Requests',
    approved: 'Approved Donations',
    schedule: 'Pickup Schedule',
    history: 'Donation History',
  };

  const tabs = [
    { id: 'all', label: `All (${modeFiltered.length})` },
    ...(mode === 'all' || mode === 'schedule'
      ? [{ id: 'pending', label: `Pending (${modeFiltered.filter((r) => r.status === 'pending').length})` }]
      : []),
    ...(mode !== 'history'
      ? [
          { id: 'accepted', label: `Accepted (${modeFiltered.filter((r) => r.status === 'accepted').length})` },
          {
            id: 'ready_for_pickup',
            label: `Ready (${modeFiltered.filter((r) => r.status === 'ready_for_pickup').length})`,
          },
          {
            id: 'handed_over',
            label: `Handed Over (${modeFiltered.filter((r) => r.status === 'handed_over').length})`,
          },
        ]
      : []),
    ...(mode === 'all' || mode === 'history'
      ? [
          {
            id: 'completed',
            label: `Completed (${modeFiltered.filter((r) => r.status === 'completed').length})`,
          },
          { id: 'rejected', label: 'Rejected' },
          {
            id: 'expired',
            label: `Expired (${modeFiltered.filter((r) => r.status === 'expired').length})`,
          },
        ]
      : []),
  ];

  return (
    <PortalLayout portalType="ngo" title={pageTitles[mode] || 'My Donation Requests'}>
      <Tabs tabs={tabs} activeTab={tab} onChange={setTab} ariaLabel="Donation status filter" />

      <ErrorBanner message={error} onRetry={loadRequests} />

      {loading ? (
        <TableSkeleton rows={4} />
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
                  <StatusBadge status={req.status} />
                </div>
                <h2 className="font-headline text-title-lg text-on-surface">
                  {req.foodListingId?.foodName} — {req.requestedQuantity}{' '}
                  {req.foodListingId?.quantityUnit || 'units'}
                </h2>
                <p className="text-body-sm text-on-surface-variant">
                  {req.restaurantId?.restaurantName} ({req.restaurantId?.address}) •{' '}
                  {req.numberOfBeneficiaries} beneficiaries • Requested{' '}
                  {formatDateTime(req.requestedAt || req.orderedAt || req.createdAt)}
                  {req.approvedAt ? ` • Approved ${formatDateTime(req.approvedAt)}` : ''}
                  {req.requestedPickupTime ? ` • Scheduled Pickup: ${formatDateTime(req.requestedPickupTime)}` : ''}
                  {req.foodListingId?.pickupDeadline ? ` • Deadline: ${formatDateTime(req.foodListingId.pickupDeadline)}` : ''}
                  {req.handedOverAt ? ` • Handed over ${formatDateTime(req.handedOverAt)}` : ''}
                  {req.pickedUpAt ? ` • Collected ${formatDateTime(req.pickedUpAt)}` : ''}
                </p>
                {req.status === 'handed_over' && (
                  <p className="text-body-sm text-primary font-medium">
                    Restaurant confirmed handover — please click Confirm Collection to complete receipt.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-gutter-sm">
                {req.status === 'handed_over' && (
                  <button
                    type="button"
                    disabled={confirmingId === req._id}
                    onClick={() => handleConfirmCollection(req._id)}
                    className="px-gutter-md py-2 rounded bg-primary-forest text-warm-ivory font-label text-label-sm hover:opacity-90 disabled:opacity-60"
                  >
                    {confirmingId === req._id ? 'Confirming...' : 'Confirm Collection'}
                  </button>
                )}
                {!['cancelled', 'rejected', 'expired'].includes(req.status) && (
                  <Link
                    to={`/ngo/pickup/${req._id}`}
                    className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-on-primary-container"
                  >
                    Pickup Pass
                  </Link>
                )}
                {['pending', 'accepted'].includes(req.status) && (
                  <button
                    type="button"
                    onClick={() => setCancelTarget(req)}
                    className="px-gutter-md py-2 rounded border border-error text-error font-label text-label-sm hover:bg-error-container"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openDonationTimeline(req)}
                  className="px-gutter-md py-2 rounded border border-outline-variant text-on-surface font-label text-label-sm hover:bg-surface-container"
                >
                  Timeline
                </button>
                <button
                  type="button"
                  onClick={() => setReportTarget(req)}
                  className="px-gutter-md py-2 rounded border border-outline-variant text-on-surface-variant font-label text-label-sm hover:bg-surface-container"
                >
                  Report Issue
                </button>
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

      <ReportIssueModal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        relatedDonationId={reportTarget?._id}
        relatedListingId={reportTarget?.foodListingId?._id}
        title={`Report Donation Issue (${reportTarget?.donationId || ''})`}
      />
      <Modal
        open={Boolean(timelineTarget)}
        onClose={() => setTimelineTarget(null)}
        title={`Donation Timeline — ${timelineTarget?.donationId || ''}`}
        subtitle="Server-recorded request, approval, handover, and collection timestamps"
      >
        <ActivityTimeline items={timelineItems} loading={timelineLoading} title="" />
      </Modal>
    </PortalLayout>
  );
};

export default NgoRequestsPage;
