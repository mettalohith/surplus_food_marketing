import { useCallback, useEffect, useState } from 'react';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import ConfirmDialog from '../../components/ConfirmDialog';
import { Modal, StatusBadge, Button } from '../../components/ui';
import adminService from '../../services/adminService';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, resolveAssetUrl } from '../../services/api';
import { FALLBACK_FOOD_IMAGE, formatCurrency, formatDateTime } from '../../utils/formatters';

export const ListingManagementPage = () => {
  const { showToast } = useToast();
  const [listings, setListings] = useState([]);
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removeReason, setRemoveReason] = useState('');
  const [removing, setRemoving] = useState(false);
  const [suspendTarget, setSuspendTarget] = useState(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [suspending, setSuspending] = useState(false);
  const [auditTarget, setAuditTarget] = useState(null);

  const loadListings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: 80 };
      if (typeFilter !== 'all') params.listingType = typeFilter;
      if (statusFilter !== 'all') params.status = statusFilter;
      if (search.trim()) params.search = search.trim();
      const res = await adminService.getListings(params);
      setListings(res.data?.listings || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load food listings.'));
    } finally {
      setLoading(false);
    }
  }, [typeFilter, statusFilter, search]);

  useEffect(() => {
    loadListings();
  }, [loadListings]);

  const handleRemove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      await adminService.removeListing(
        removeTarget._id,
        removeReason || 'Removed by platform administrator'
      );
      showToast('Listing removed and restaurant notified.', 'success');
      setRemoveTarget(null);
      setRemoveReason('');
      loadListings();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to remove listing.'), 'error');
    } finally {
      setRemoving(false);
    }
  };

  const handleToggleSuspend = async () => {
    if (!suspendTarget) return;
    const isCurrentlySuspended = suspendTarget.status === 'suspended';
    setSuspending(true);
    try {
      await adminService.suspendListing(suspendTarget._id, {
        suspend: !isCurrentlySuspended,
        reason: suspendReason || (!isCurrentlySuspended ? 'Suspended pending food-safety investigation' : ''),
      });
      showToast(
        isCurrentlySuspended
          ? 'Listing restored to active marketplace.'
          : 'Listing suspended pending investigation and restaurant violation logged.',
        'success'
      );
      setSuspendTarget(null);
      setSuspendReason('');
      loadListings();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update suspension status.'), 'error');
    } finally {
      setSuspending(false);
    }
  };

  return (
    <PortalLayout
      portalType="admin"
      title="Food Listing Moderation"
      headerRight={
        <span className="text-body-sm text-on-surface-variant">
          {listings.length} Total Listings
        </span>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="flex flex-wrap gap-gutter-xs">
          {[
            { id: 'all', label: 'All Types' },
            { id: 'discounted', label: 'Paid (Discounted)' },
            { id: 'donation', label: 'Free Donations' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={`px-gutter-md py-1.5 rounded-full font-label text-label-sm ${
                typeFilter === t.id
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface border border-outline-variant text-on-surface-variant'
              }`}
            >
              {t.label}
            </button>
          ))}
          {['all', 'available', 'expired', 'suspended'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-gutter-md py-1.5 rounded-full font-label text-label-sm capitalize ${
                statusFilter === st
                  ? 'bg-primary-forest text-warm-ivory'
                  : 'bg-surface border border-outline-variant text-on-surface-variant'
              }`}
            >
              {st === 'all' ? 'All Statuses' : st}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search food..."
          className="rounded border border-outline-variant bg-surface px-gutter-md py-1.5 text-body-sm w-full sm:w-60"
        />
      </div>

      <ErrorBanner message={error} onRetry={loadListings} />

      {loading ? (
        <LoadingSpinner label="Loading platform listings..." />
      ) : (
        <div className="bg-surface border border-outline-variant rounded-lg overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container-low border-b border-outline-variant">
                <tr>
                  <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                    Food Item
                  </th>
                  <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                    Restaurant
                  </th>
                  <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                    Type
                  </th>
                  <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                    Quantity
                  </th>
                  <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                    Price
                  </th>
                  <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                    Pickup Deadline
                  </th>
                  <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                    Status
                  </th>
                  <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                    Moderation
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-body-sm">
                {listings.map((item) => (
                  <tr key={item._id}>
                    <td className="px-gutter-md py-3 flex items-center gap-gutter-sm">
                      <img
                        src={resolveAssetUrl(item.foodImage, FALLBACK_FOOD_IMAGE)}
                        onError={(e) => {
                          e.currentTarget.src = FALLBACK_FOOD_IMAGE;
                        }}
                        alt={item.foodName}
                        className="w-10 h-10 rounded object-cover"
                      />
                      <span className="font-semibold text-on-surface">{item.foodName}</span>
                    </td>
                    <td className="px-gutter-md py-3">
                      {item.restaurantId?.restaurantName || 'Restaurant'}
                    </td>
                    <td className="px-gutter-md py-3">
                      <StatusBadge
                        status={item.listingType}
                        label={item.listingType === 'donation' ? 'Free Donation' : 'Discounted'}
                      />
                    </td>
                    <td className="px-gutter-md py-3 tabular-nums">
                      {item.quantityAvailable} {item.quantityUnit}
                    </td>
                    <td className="px-gutter-md py-3 tabular-nums">
                      {item.listingType === 'donation' ? (
                        <span className="font-semibold text-primary">Free</span>
                      ) : (
                        formatCurrency(item.discountedPrice)
                      )}
                    </td>
                    <td className="px-gutter-md py-3">{formatDateTime(item.pickupDeadline)}</td>
                    <td className="px-gutter-md py-3">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-gutter-md py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAuditTarget(item)}
                          className="px-2.5 py-1 rounded border border-outline-variant text-on-surface font-label text-label-sm hover:bg-surface-container"
                        >
                          Audit
                        </button>
                        {!['removed', 'completed', 'expired'].includes(item.status) && (
                          <button
                            type="button"
                            onClick={() => setSuspendTarget(item)}
                            className="px-2.5 py-1 rounded border border-accent text-on-warning-container font-label text-label-sm hover:bg-warning-container"
                          >
                            {item.status === 'suspended' ? 'Restore' : 'Suspend'}
                          </button>
                        )}
                        {item.status !== 'removed' && (
                          <button
                            type="button"
                            onClick={() => setRemoveTarget(item)}
                            className="px-2.5 py-1 rounded border border-error text-error font-label text-label-sm hover:bg-error-container"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title={`Remove "${removeTarget?.foodName}"?`}
        message="This immediately hides the listing from public discovery and notifies the restaurant."
        confirmLabel="Remove Listing"
        destructive
        loading={removing}
        onCancel={() => {
          setRemoveTarget(null);
          setRemoveReason('');
        }}
        onConfirm={handleRemove}
      >
        <input
          type="text"
          value={removeReason}
          onChange={(e) => setRemoveReason(e.target.value)}
          placeholder="Moderation reason..."
          className="rounded border border-outline-variant px-gutter-md py-2 text-body-sm"
        />
      </ConfirmDialog>
      <ConfirmDialog
        open={Boolean(suspendTarget)}
        title={
          suspendTarget?.status === 'suspended'
            ? `Restore "${suspendTarget?.foodName}"?`
            : `Suspend "${suspendTarget?.foodName}" Pending Investigation?`
        }
        message={
          suspendTarget?.status === 'suspended'
            ? 'Restoring makes this listing live again if pickup deadline has not passed.'
            : 'Suspending pauses all public visibility, logs a compliance record, and notifies the restaurant.'
        }
        confirmLabel={suspendTarget?.status === 'suspended' ? 'Restore Listing' : 'Suspend Listing'}
        destructive={suspendTarget?.status !== 'suspended'}
        loading={suspending}
        onCancel={() => {
          setSuspendTarget(null);
          setSuspendReason('');
        }}
        onConfirm={handleToggleSuspend}
      >
        {suspendTarget?.status !== 'suspended' && (
          <input
            type="text"
            value={suspendReason}
            onChange={(e) => setSuspendReason(e.target.value)}
            placeholder="Investigation / suspension reason..."
            className="rounded border border-outline-variant px-gutter-md py-2 text-body-sm"
          />
        )}
      </ConfirmDialog>

      <Modal
        open={Boolean(auditTarget)}
        onClose={() => setAuditTarget(null)}
        title={`Listing Audit History — ${auditTarget?.foodName || ''}`}
        subtitle="System-recorded creation, edits, and administrative moderation events."
        footer={
          <Button variant="secondary" onClick={() => setAuditTarget(null)}>
            Close
          </Button>
        }
      >
        {auditTarget?.auditHistory?.length ? (
          <ul className="flex flex-col gap-3">
            {auditTarget.auditHistory.map((entry, idx) => (
              <li
                key={idx}
                className="border border-outline-variant rounded-md p-3 bg-surface-container-low/50 text-body-sm flex flex-col gap-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <StatusBadge status={entry.action || 'updated'} label={entry.action} />
                  <span className="text-label-sm text-on-surface-variant">
                    {formatDateTime(entry.timestamp)}
                  </span>
                </div>
                <p className="text-on-surface font-medium">{entry.summary}</p>
                <span className="text-label-sm text-on-surface-variant capitalize">
                  Actor role: {entry.actorRole || 'system'}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body-sm text-on-surface-variant">
            No audit events recorded for this listing yet.
          </p>
        )}
      </Modal>
    </PortalLayout>
  );
};

export default ListingManagementPage;
