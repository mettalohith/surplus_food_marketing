import { useCallback, useEffect, useState } from 'react';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import EmptyState from '../../components/EmptyState';
import ConfirmDialog from '../../components/ConfirmDialog';
import adminService from '../../services/adminService';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../services/api';

export const VerificationManagementPage = () => {
  const { showToast } = useToast();
  const [statusFilter, setStatusFilter] = useState('pending');
  const [data, setData] = useState({ restaurants: [], ngos: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminService.getVerifications({ status: statusFilter });
      setData(res.data || { restaurants: [], ngos: [] });
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load verification requests.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleApprove = async (id, label) => {
    setActionLoading(true);
    try {
      await adminService.approveVerification(id, 'Approved by platform administrator');
      showToast(`${label} approved and notified!`, 'success');
      loadQueue();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to approve verification.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    setActionLoading(true);
    try {
      await adminService.rejectVerification(
        rejectTarget.id,
        rejectReason || 'Verification requirements not met'
      );
      showToast(`${rejectTarget.label} rejected.`, 'info');
      setRejectTarget(null);
      setRejectReason('');
      loadQueue();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to reject verification.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const totalCount = (data.restaurants?.length || 0) + (data.ngos?.length || 0);

  return (
    <PortalLayout
      portalType="admin"
      title="Verification Management"
      headerRight={
        <span className="px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
          {totalCount} {statusFilter.replace('_', ' ')}
        </span>
      }
    >
      <div className="flex flex-wrap gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
        {['pending', 'demo_verified', 'verified', 'rejected'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-gutter-md py-1.5 rounded-full font-label text-label-md capitalize ${
              statusFilter === st
                ? 'bg-primary text-on-primary'
                : 'bg-surface border border-outline-variant text-on-surface-variant'
            }`}
          >
            {st.replace(/_/g, ' ')}
          </button>
        ))}
      </div>

      <ErrorBanner message={error} onRetry={loadQueue} />

      {loading ? (
        <LoadingSpinner label="Loading verification queue..." />
      ) : totalCount === 0 ? (
        <EmptyState
          icon="verified_user"
          title={`No ${statusFilter} verification requests`}
          description="Restaurant FSSAI and NGO registration applications appear here."
        />
      ) : (
        <div className="flex flex-col gap-gutter-md">
          {data.ngos.map((ngo) => (
            <article
              key={ngo._id}
              className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-gutter-md">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full bg-donation-highlight text-on-donation-highlight font-label text-label-sm">
                    NGO Application
                  </span>
                  <h2 className="font-headline text-title-lg text-on-surface mt-gutter-xs">
                    {ngo.ngoDetails?.organizationName || ngo.name}
                  </h2>
                  <p className="text-body-sm text-on-surface-variant">
                    Contact: {ngo.ngoDetails?.contactPerson} ({ngo.phone}) • {ngo.address}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-surface-container font-label text-label-sm capitalize">
                  {ngo.verificationStatus}
                </span>
              </div>
              <div className="bg-surface-container-low border border-outline-variant rounded p-gutter-md flex flex-wrap gap-gutter-md text-body-sm">
                <span>
                  <strong>Reg ID:</strong>{' '}
                  <span className="font-mono">{ngo.ngoDetails?.registrationNumber}</span>
                </span>
                <span>
                  <strong>Type:</strong> {ngo.ngoDetails?.organizationType}
                </span>
                <span>
                  <strong>Email:</strong> {ngo.email}
                </span>
              </div>
              {ngo.verificationStatus !== 'verified' && (
                <div className="flex flex-wrap gap-gutter-sm">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() =>
                      handleApprove(ngo._id, ngo.ngoDetails?.organizationName || ngo.name)
                    }
                    className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-on-primary-container"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() =>
                      setRejectTarget({
                        id: ngo._id,
                        label: ngo.ngoDetails?.organizationName || ngo.name,
                      })
                    }
                    className="px-gutter-md py-2 rounded border border-error text-error font-label text-label-md hover:bg-error-container"
                  >
                    Reject
                  </button>
                </div>
              )}
            </article>
          ))}

          {data.restaurants.map((rest) => (
            <article
              key={rest._id}
              className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-gutter-md">
                <div>
                  <span className="px-2.5 py-0.5 rounded-full bg-discount-highlight text-on-discount-highlight font-label text-label-sm">
                    Restaurant Application
                  </span>
                  <h2 className="font-headline text-title-lg text-on-surface mt-gutter-xs">
                    {rest.restaurantName}
                  </h2>
                  <p className="text-body-sm text-on-surface-variant">
                    Owner: {rest.ownerName} ({rest.phone}) • {rest.address}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-surface-container font-label text-label-sm capitalize">
                  {rest.verificationStatus?.replace('_', ' ')}
                </span>
              </div>
              <div className="bg-surface-container-low border border-outline-variant rounded p-gutter-md flex flex-wrap gap-gutter-md text-body-sm">
                <span>
                  <strong>FSSAI:</strong>{' '}
                  <span className="font-mono">{rest.foodSafetyLicenseNumber}</span>
                </span>
                <span>
                  <strong>Type:</strong> {rest.restaurantType}
                </span>
                <span>
                  <strong>Email:</strong> {rest.userId?.email}
                </span>
              </div>
              {rest.verificationStatus !== 'verified' && (
                <div className="flex flex-wrap gap-gutter-sm">
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleApprove(rest._id, rest.restaurantName)}
                    className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-on-primary-container"
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => setRejectTarget({ id: rest._id, label: rest.restaurantName })}
                    className="px-gutter-md py-2 rounded border border-error text-error font-label text-label-md hover:bg-error-container"
                  >
                    Reject
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        title={`Reject ${rejectTarget?.label}?`}
        message="Provide a reason so the applicant knows what documentation is missing."
        confirmLabel="Reject Application"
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
          placeholder="Rejection reason..."
          className="rounded border border-outline-variant px-gutter-md py-2 text-body-sm"
        />
      </ConfirmDialog>
    </PortalLayout>
  );
};

export default VerificationManagementPage;
