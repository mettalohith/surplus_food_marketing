import { useCallback, useEffect, useState } from 'react';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import EmptyState from '../../components/EmptyState';
import ConfirmDialog from '../../components/ConfirmDialog';
import { StatusBadge } from '../../components/ui';
import adminService from '../../services/adminService';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, resolveAssetUrl } from '../../services/api';

export const ComplaintManagementPage = () => {
  const { showToast } = useToast();
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [resolveTarget, setResolveTarget] = useState(null);
  const [adminResponse, setAdminResponse] = useState('');
  const [investigationNotes, setInvestigationNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadComplaints = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminService.getComplaints({ limit: 50 });
      setComplaints(res.data?.complaints || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load complaints.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadComplaints();
  }, [loadComplaints]);

  const handleResolve = async () => {
    if (!resolveTarget) return;
    setSubmitting(true);
    try {
      await adminService.resolveComplaint(resolveTarget.id, {
        status: resolveTarget.status,
        adminResponse:
          adminResponse ||
          (resolveTarget.issueRefund
            ? 'Refund issued and complaint resolved.'
            : 'Reviewed and closed by administrator.'),
        investigationNotes: investigationNotes || undefined,
        issueRefund: Boolean(resolveTarget.issueRefund),
      });
      showToast('Complaint updated and reporter notified.', 'success');
      setResolveTarget(null);
      setAdminResponse('');
      setInvestigationNotes('');
      loadComplaints();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update complaint.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const openCount = complaints.filter((c) => c.status === 'open').length;

  return (
    <PortalLayout
      portalType="admin"
      title="Complaint Management"
      headerRight={
        <span className="px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
          {openCount} Open Case{openCount === 1 ? '' : 's'}
        </span>
      }
    >
      <ErrorBanner message={error} onRetry={loadComplaints} />

      {loading ? (
        <LoadingSpinner label="Loading complaints..." />
      ) : complaints.length === 0 ? (
        <EmptyState
          icon="report_problem"
          title="No complaints filed"
          description="Customer and NGO issue reports will appear here for moderation."
        />
      ) : (
        <div className="flex flex-col gap-gutter-md">
          {complaints.map((cmp) => (
            <article
              key={cmp._id}
              className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  <span className="font-mono text-mono-md font-semibold text-on-surface">
                    #{cmp._id.slice(-6).toUpperCase()}
                  </span>
                  <StatusBadge status={cmp.status} />
                </div>
                <span className="text-body-sm text-on-surface-variant capitalize">
                  Category: {cmp.category.replace(/_/g, ' ')}
                  {cmp.relatedOrderId?.orderId && ` • Order ${cmp.relatedOrderId.orderId}`}
                  {cmp.relatedDonationId?.donationId &&
                    ` • Donation ${cmp.relatedDonationId.donationId}`}
                  {cmp.relatedListingId?.foodName && ` • Listing ${cmp.relatedListingId.foodName}`}
                </span>
              </div>

              <div>
                <p className="font-title text-title-md text-on-surface">
                  Reported by: {cmp.reportedBy?.name || 'User'} ({cmp.reportedBy?.email})
                </p>
                <p className="text-body-md text-on-surface-variant mt-gutter-xs">
                  {cmp.description}
                </p>
                {cmp.adminResponse && (
                  <p className="text-body-sm text-primary mt-1">
                    Admin Response: {cmp.adminResponse}
                  </p>
                )}
                {cmp.investigationNotes && (
                  <p className="text-body-sm text-on-surface-variant mt-1 bg-surface-container-low rounded px-2.5 py-1.5">
                    Investigation Notes: {cmp.investigationNotes}
                  </p>
                )}
              </div>

              {cmp.evidenceImages?.length > 0 && (
                <div className="flex flex-wrap gap-gutter-sm">
                  {cmp.evidenceImages.map((img, i) => (
                    <a
                      key={i}
                      href={resolveAssetUrl(img)}
                      target="_blank"
                      rel="noreferrer"
                      className="block"
                    >
                      <img
                        src={resolveAssetUrl(img)}
                        alt={`Evidence ${i + 1}`}
                        className="w-20 h-20 rounded object-cover border border-outline-variant"
                      />
                    </a>
                  ))}
                </div>
              )}

              {!['resolved', 'dismissed'].includes(cmp.status) && (
                <div className="flex flex-wrap gap-gutter-sm">
                  {cmp.relatedOrderId && (
                    <button
                      type="button"
                      onClick={() =>
                        setResolveTarget({
                          id: cmp._id,
                          status: 'resolved',
                          issueRefund: true,
                          title: 'Issue Refund & Resolve Complaint',
                        })
                      }
                      className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-md"
                    >
                      Issue Refund &amp; Resolve
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setResolveTarget({
                        id: cmp._id,
                        status: 'resolved',
                        issueRefund: false,
                        title: 'Resolve Complaint',
                      })
                    }
                    className="px-gutter-md py-2 rounded border border-primary text-primary font-label text-label-md"
                  >
                    Mark Resolved
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setResolveTarget({
                        id: cmp._id,
                        status: 'dismissed',
                        issueRefund: false,
                        title: 'Dismiss Complaint',
                      })
                    }
                    className="px-gutter-md py-2 rounded border border-outline-variant text-on-surface font-label text-label-md"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(resolveTarget)}
        title={resolveTarget?.title || 'Update Complaint'}
        message="Enter a response for the reporting user."
        confirmLabel="Submit Decision"
        loading={submitting}
        onCancel={() => {
          setResolveTarget(null);
          setAdminResponse('');
          setInvestigationNotes('');
        }}
        onConfirm={handleResolve}
      >
        <div className="flex flex-col gap-2">
          <textarea
            rows={3}
            value={adminResponse}
            onChange={(e) => setAdminResponse(e.target.value)}
            placeholder="Admin resolution notes sent to reporter..."
            className="rounded border border-outline-variant px-gutter-md py-2 text-body-sm"
          />
          <textarea
            rows={2}
            value={investigationNotes}
            onChange={(e) => setInvestigationNotes(e.target.value)}
            placeholder="Internal investigation notes (optional)..."
            className="rounded border border-outline-variant px-gutter-md py-2 text-body-sm"
          />
        </div>
      </ConfirmDialog>
    </PortalLayout>
  );
};

export default ComplaintManagementPage;
