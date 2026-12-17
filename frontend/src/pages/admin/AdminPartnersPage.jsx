import { useCallback, useEffect, useState } from 'react';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import EmptyState from '../../components/EmptyState';
import ConfirmDialog from '../../components/ConfirmDialog';
import { Modal, StatusBadge, Button } from '../../components/ui';
import adminService from '../../services/adminService';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../services/api';

const PAGE_TITLES = {
  restaurants: 'Restaurant Management',
  ngos: 'NGO Management',
  customers: 'Customer Management',
};

export const AdminPartnersPage = ({ mode = 'restaurants' }) => {
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [detailTarget, setDetailTarget] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: 60 };
      if (search.trim()) params.search = search.trim();
      if (statusFilter !== 'all') {
        if (mode === 'customers') {
          params.accountStatus = statusFilter;
        } else {
          params.verificationStatus = statusFilter;
        }
      }

      if (mode === 'restaurants') {
        const res = await adminService.getRestaurants(params);
        setItems(res.data?.restaurants || []);
      } else if (mode === 'ngos') {
        const res = await adminService.getNgos(params);
        setItems(res.data?.ngos || []);
      } else {
        const res = await adminService.getUsers({ ...params, role: 'customer' });
        setItems(res.data?.users || []);
      }
    } catch (err) {
      setError(extractErrorMessage(err, `Failed to load ${mode}.`));
    } finally {
      setLoading(false);
    }
  }, [mode, search, statusFilter]);

  useEffect(() => {
    setStatusFilter('all');
    setSearch('');
  }, [mode]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const handleApprove = async (targetId, label) => {
    setActionLoading(true);
    try {
      await adminService.approveVerification(targetId, 'Approved by platform administrator');
      showToast(`${label} marked officially verified.`, 'success');
      loadItems();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to approve verification.'), 'error');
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
        rejectReason || 'Verification criteria not met'
      );
      showToast(`${rejectTarget.label} verification rejected.`, 'info');
      setRejectTarget(null);
      setRejectReason('');
      loadItems();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to reject verification.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleAccountStatus = async (item) => {
    setActionLoading(true);
    try {
      if (mode === 'restaurants') {
        const current = item.userId?.accountStatus || 'active';
        const nextStatus = current === 'suspended' ? 'active' : 'suspended';
        await adminService.updateRestaurantStatus(item._id, {
          accountStatus: nextStatus,
          notes: nextStatus === 'suspended' ? 'Suspended by admin review' : 'Reactivated by admin',
        });
        showToast(`Restaurant ${nextStatus === 'suspended' ? 'suspended' : 'reactivated'}.`, 'success');
      } else {
        const current = item.accountStatus || 'active';
        const nextStatus = current === 'suspended' ? 'active' : 'suspended';
        await adminService.updateUserStatus(item._id, nextStatus);
        showToast(`Account ${nextStatus === 'suspended' ? 'suspended' : 'reactivated'}.`, 'success');
      }
      loadItems();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to update account status.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const filters =
    mode === 'customers'
      ? ['all', 'active', 'suspended']
      : ['all', 'pending', 'demo_verified', 'verified', 'rejected'];

  return (
    <PortalLayout
      portalType="admin"
      title={PAGE_TITLES[mode] || 'Partner Management'}
      headerRight={
        <span className="text-body-sm text-on-surface-variant">{items.length} Records</span>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex flex-wrap gap-gutter-xs">
          {filters.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={`px-gutter-md py-1.5 rounded-full font-label text-label-sm capitalize ${
                statusFilter === f
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface border border-outline-variant text-on-surface-variant'
              }`}
            >
              {f.replace(/_/g, ' ')}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${mode}...`}
          className="rounded border border-outline-variant bg-surface px-gutter-md py-1.5 text-body-sm w-full sm:w-64"
        />
      </div>

      <ErrorBanner message={error} onRetry={loadItems} />

      {loading ? (
        <LoadingSpinner label={`Loading ${mode}...`} />
      ) : items.length === 0 ? (
        <EmptyState
          icon="group"
          title={`No ${mode} found`}
          description="Try clearing the search query or changing the status filter."
        />
      ) : (
        <div className="bg-surface border border-outline-variant rounded-lg overflow-hidden shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                  {mode === 'restaurants' ? 'Restaurant' : mode === 'ngos' ? 'Organization' : 'Customer'}
                </th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                  Contact &amp; Email
                </th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                  {mode === 'restaurants'
                    ? 'FSSAI License'
                    : mode === 'ngos'
                    ? 'Reg ID & Location'
                    : 'Address'}
                </th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                  Status
                </th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-body-sm">
              {items.map((item) => {
                const isDemoItem = Boolean(item.isDemo || item.userId?.isDemo);
                const accountStatus =
                  mode === 'restaurants' ? item.userId?.accountStatus || 'active' : item.accountStatus;
                const displayName =
                  mode === 'restaurants'
                    ? item.restaurantName
                    : mode === 'ngos'
                    ? item.ngoDetails?.organizationName || item.name
                    : item.name;

                return (
                  <tr key={item._id}>
                    <td className="px-gutter-md py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-on-surface">{displayName}</span>
                        {isDemoItem && <StatusBadge status="demo" label="DEMO" />}
                      </div>
                      {mode === 'restaurants' && (
                        <span className="text-label-sm text-on-surface-variant block">
                          Owner: {item.ownerName} • {item.restaurantType}
                        </span>
                      )}
                      {mode === 'ngos' && (
                        <span className="text-label-sm text-on-surface-variant capitalize block">
                          {item.ngoDetails?.organizationType || 'ngo'}
                        </span>
                      )}
                    </td>
                    <td className="px-gutter-md py-3">
                      <span className="block text-on-surface">
                        {mode === 'restaurants' ? item.userId?.email : item.email}
                      </span>
                      <span className="text-label-sm text-on-surface-variant">{item.phone}</span>
                    </td>
                    <td className="px-gutter-md py-3">
                      {mode === 'restaurants' ? (
                        <span className="font-mono text-on-surface">{item.foodSafetyLicenseNumber}</span>
                      ) : mode === 'ngos' ? (
                        <div>
                          <span className="font-mono block text-on-surface">
                            {item.ngoDetails?.registrationNumber || 'N/A'}
                          </span>
                          <span className="text-label-sm text-on-surface-variant">{item.address}</span>
                        </div>
                      ) : (
                        <span className="text-on-surface-variant">{item.address}</span>
                      )}
                    </td>
                    <td className="px-gutter-md py-3">
                      <div className="flex flex-wrap gap-1">
                        {mode !== 'customers' && <StatusBadge status={item.verificationStatus} />}
                        <StatusBadge status={accountStatus} />
                      </div>
                    </td>
                    <td className="px-gutter-md py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailTarget(item)}
                          className="px-2.5 py-1 rounded border border-outline-variant text-on-surface font-label text-label-sm hover:bg-surface-container"
                        >
                          View
                        </button>
                        {mode !== 'customers' && item.verificationStatus !== 'verified' && (
                          <button
                            type="button"
                            disabled={actionLoading}
                            onClick={() => handleApprove(item._id, displayName)}
                            className="px-2.5 py-1 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-on-primary-container"
                          >
                            Approve
                          </button>
                        )}
                        {mode !== 'customers' && item.verificationStatus !== 'rejected' && (
                          <button
                            type="button"
                            disabled={actionLoading}
                            onClick={() => setRejectTarget({ id: item._id, label: displayName })}
                            className="px-2.5 py-1 rounded border border-error text-error font-label text-label-sm hover:bg-error-container"
                          >
                            Reject
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => handleToggleAccountStatus(item)}
                          className={`px-2.5 py-1 rounded border font-label text-label-sm ${
                            accountStatus === 'suspended'
                              ? 'border-primary text-primary hover:bg-primary-container'
                              : 'border-warning text-on-warning-container hover:bg-warning-container'
                          }`}
                        >
                          {accountStatus === 'suspended' ? 'Reactivate' : 'Suspend'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={
          mode === 'restaurants'
            ? detailTarget?.restaurantName
            : mode === 'ngos'
            ? detailTarget?.ngoDetails?.organizationName || detailTarget?.name
            : detailTarget?.name
        }
        subtitle={`Account & verification profile (${mode})`}
      >
        {detailTarget && (
          <div className="flex flex-col gap-gutter-sm text-body-sm">
            <p>
              <strong>Address:</strong> {detailTarget.address}
            </p>
            <p>
              <strong>Phone:</strong> {detailTarget.phone}
            </p>
            {mode === 'restaurants' && (
              <>
                <p>
                  <strong>FSSAI License:</strong>{' '}
                  <span className="font-mono">{detailTarget.foodSafetyLicenseNumber}</span>
                </p>
                <p>
                  <strong>Description:</strong> {detailTarget.description || 'N/A'}
                </p>
                <p>
                  <strong>Violations Logged:</strong> {detailTarget.violationCount || 0}
                </p>
              </>
            )}
            {mode === 'ngos' && (
              <>
                <p>
                  <strong>Registration ID:</strong>{' '}
                  <span className="font-mono">{detailTarget.ngoDetails?.registrationNumber}</span>
                </p>
                <p>
                  <strong>Contact Person:</strong> {detailTarget.ngoDetails?.contactPerson}
                </p>
                <p>
                  <strong>Mission:</strong> {detailTarget.ngoDetails?.description || 'N/A'}
                </p>
              </>
            )}
            <div className="flex justify-end pt-2">
              <Button variant="secondary" onClick={() => setDetailTarget(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        title={`Reject ${rejectTarget?.label}?`}
        message="Provide a reason why verification was rejected."
        confirmLabel="Confirm Rejection"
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
          className="w-full rounded border border-outline-variant px-gutter-md py-2 text-body-md"
        />
      </ConfirmDialog>
    </PortalLayout>
  );
};

export default AdminPartnersPage;
