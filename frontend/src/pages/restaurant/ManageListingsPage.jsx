import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import EmptyState from '../../components/EmptyState';
import ConfirmDialog from '../../components/ConfirmDialog';
import { Modal, StatusBadge, Button } from '../../components/ui';
import ActivityTimeline from '../../components/ActivityTimeline';
import restaurantService from '../../services/restaurantService';
import foodService from '../../services/foodService';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, resolveAssetUrl } from '../../services/api';
import {
  FALLBACK_FOOD_IMAGE,
  formatCurrency,
  formatDateTime,
  getListingTemporalState,
} from '../../utils/formatters';

export const ManageListingsPage = () => {
  const { showToast } = useToast();
  const [listings, setListings] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Edit modal
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [auditTarget, setAuditTarget] = useState(null);

  const loadListings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await restaurantService.getMyListings({ limit: 50 });
      setListings(res.data?.listings || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load your food listings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadListings();
  }, [loadListings]);

  const filtered = useMemo(() => {
    if (filter === 'all') return listings;
    if (filter === 'discounted' || filter === 'donation') {
      return listings.filter((l) => l.listingType === filter);
    }
    return listings.filter((l) => l.status === filter);
  }, [listings, filter]);

  const handleTogglePause = async (listing) => {
    try {
      const res = await foodService.togglePause(listing._id);
      const updated = res.data?.listing;
      setListings((prev) => prev.map((l) => (l._id === listing._id ? updated : l)));
      showToast(res.message, 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to update listing status.'), 'error');
    }
  };

  const openEdit = (listing) => {
    setEditing(listing);
    setEditForm({
      foodName: listing.foodName,
      description: listing.description,
      quantityAvailable: listing.quantityAvailable,
      originalPrice: listing.originalPrice,
      discountedPrice: listing.discountedPrice,
      storageInstructions: listing.storageInstructions || '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const res = await foodService.update(editing._id, editForm);
      const updated = res.data?.listing;
      setListings((prev) => prev.map((l) => (l._id === editing._id ? updated : l)));
      showToast('Listing updated successfully.', 'success');
      setEditing(null);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update listing.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await foodService.remove(deleteTarget._id, 'Removed by restaurant');
      const updated = res.data?.listing;
      setListings((prev) => prev.map((l) => (l._id === deleteTarget._id ? updated : l)));
      showToast('Listing removed.', 'success');
      setDeleteTarget(null);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to remove listing.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const filterTabs = [
    { id: 'all', label: `All (${listings.length})` },
    {
      id: 'discounted',
      label: `Discounted (${listings.filter((l) => l.listingType === 'discounted').length})`,
    },
    {
      id: 'donation',
      label: `Free Donations (${listings.filter((l) => l.listingType === 'donation').length})`,
    },
    { id: 'paused', label: 'Paused' },
    { id: 'completed', label: 'Completed' },
    { id: 'expired', label: 'Expired' },
  ];

  return (
    <PortalLayout
      portalType="restaurant"
      title="Manage Listings"
      headerRight={
        <Link
          to="/restaurant/add-listing"
          className="bg-primary text-on-primary px-gutter-md py-2 rounded font-label text-label-md hover:bg-on-primary-container"
        >
          + Add Listing
        </Link>
      }
    >
      <div className="flex flex-wrap gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
        {filterTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilter(t.id)}
            className={`px-gutter-md py-1.5 rounded-full font-label text-label-md ${
              filter === t.id
                ? 'bg-primary text-on-primary'
                : 'bg-surface border border-outline-variant text-on-surface-variant'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <ErrorBanner message={error} onRetry={loadListings} />

      {loading ? (
        <LoadingSpinner label="Loading your food listings..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="inventory_2"
          title="No listings in this view"
          description="Create a new discounted or free donation listing to connect with local customers and NGOs."
          actionLabel="Add Food Listing"
          actionTo="/restaurant/add-listing"
        />
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-lg">
          {filtered.map((item) => {
            const isImmutable = ['expired', 'removed', 'completed', 'suspended'].includes(
              item.status
            );
            return (
              <article
                key={item._id}
                className="bg-surface border border-outline-variant rounded-lg overflow-hidden shadow-sm flex flex-col justify-between"
              >
                <div>
                  <img
                    src={resolveAssetUrl(item.foodImage, FALLBACK_FOOD_IMAGE)}
                    onError={(e) => {
                      e.currentTarget.src = FALLBACK_FOOD_IMAGE;
                    }}
                    alt={item.foodName}
                    className="w-full h-40 object-cover"
                  />
                  <div className="p-gutter-md flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge
                        status={item.listingType}
                        label={item.listingType === 'donation' ? 'Free Donation' : 'Discounted'}
                      />
                      <StatusBadge status={item.status} />
                    </div>
                    <h2 className="font-headline text-title-lg text-on-surface">{item.foodName}</h2>
                    <p className="text-body-sm text-on-surface-variant">
                      {item.quantityAvailable} {item.quantityUnit} remaining •{' '}
                      {item.listingType === 'donation'
                        ? 'Free for NGOs'
                        : `${formatCurrency(item.discountedPrice)} (was ${formatCurrency(
                            item.originalPrice
                          )})`}
                    </p>
                    <p className="text-body-sm text-on-surface-variant">
                      Prepared: {formatDateTime(item.preparedAt || item.preparationDateTime)}
                    </p>
                    <p className="text-body-sm text-on-surface-variant">
                      Published: {formatDateTime(item.publishedAt || item.listedAt || item.createdAt)}
                    </p>
                    <p className="text-body-sm text-on-surface-variant">
                      Available from: {formatDateTime(item.availableFrom || item.pickupStartTime)}
                    </p>
                    <p className="text-body-sm text-on-surface-variant">
                      Deadline: {formatDateTime(item.expiresAt || item.pickupDeadline)} (
                      <span className="font-semibold text-primary">
                        {getListingTemporalState(item).countdownText}
                      </span>
                      )
                    </p>
                    {item.status === 'suspended' && item.suspendedReason && (
                      <p className="text-body-sm text-error bg-error-container rounded px-2 py-1">
                        Suspended: {item.suspendedReason}
                      </p>
                    )}
                  </div>
                </div>

                <div className="px-gutter-md pb-gutter-md pt-gutter-sm border-t border-outline-variant flex flex-wrap gap-gutter-sm">
                  <button
                    type="button"
                    disabled={isImmutable}
                    onClick={() => openEdit(item)}
                    className="flex-1 py-2 rounded border border-outline-variant font-label text-label-sm hover:bg-surface-container disabled:opacity-40"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={isImmutable}
                    onClick={() => handleTogglePause(item)}
                    className="flex-1 py-2 rounded border border-outline-variant font-label text-label-sm hover:bg-surface-container disabled:opacity-40"
                  >
                    {item.status === 'paused' ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuditTarget(item)}
                    className="py-2 px-3 rounded border border-outline-variant font-label text-label-sm hover:bg-surface-container"
                  >
                    Audit
                  </button>
                  <button
                    type="button"
                    disabled={item.status === 'removed'}
                    onClick={() => setDeleteTarget(item)}
                    className="py-2 px-3 rounded border border-error text-error font-label text-label-sm hover:bg-error-container disabled:opacity-40"
                  >
                    Remove
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-gutter-md">
          <form
            onSubmit={handleSaveEdit}
            className="bg-surface border border-outline-variant rounded-xl max-w-md w-full p-gutter-lg shadow-lg flex flex-col gap-gutter-md"
          >
            <h3 className="font-headline text-title-lg text-on-surface">
              Edit Listing: {editing.foodName}
            </h3>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Food Name</span>
              <input
                type="text"
                required
                value={editForm.foodName}
                onChange={(e) => setEditForm((p) => ({ ...p, foodName: e.target.value }))}
                className="rounded border border-outline-variant px-gutter-md py-2"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">
                Available Quantity ({editing.quantityUnit})
              </span>
              <input
                type="number"
                min={0}
                required
                value={editForm.quantityAvailable}
                onChange={(e) => setEditForm((p) => ({ ...p, quantityAvailable: e.target.value }))}
                className="rounded border border-outline-variant px-gutter-md py-2"
              />
            </label>
            {editing.listingType === 'discounted' && (
              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Original (₹)</span>
                  <input
                    type="number"
                    min={1}
                    value={editForm.originalPrice}
                    onChange={(e) => setEditForm((p) => ({ ...p, originalPrice: e.target.value }))}
                    className="rounded border border-outline-variant px-gutter-md py-2"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Discounted (₹)</span>
                  <input
                    type="number"
                    min={0}
                    value={editForm.discountedPrice}
                    onChange={(e) => setEditForm((p) => ({ ...p, discountedPrice: e.target.value }))}
                    className="rounded border border-outline-variant px-gutter-md py-2"
                  />
                </label>
              </div>
            )}
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Storage Instructions</span>
              <input
                type="text"
                value={editForm.storageInstructions}
                onChange={(e) => setEditForm((p) => ({ ...p, storageInstructions: e.target.value }))}
                className="rounded border border-outline-variant px-gutter-md py-2"
              />
            </label>
            <div className="flex justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-gutter-md py-2 rounded border border-outline-variant font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-md"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Remove "${deleteTarget?.foodName}"?`}
        message="Removed listings will no longer appear in customer or NGO discovery."
        confirmLabel="Remove Listing"
        destructive
        loading={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />

      <Modal
        open={Boolean(auditTarget)}
        onClose={() => setAuditTarget(null)}
        title={`Listing Audit History — ${auditTarget?.foodName || ''}`}
        subtitle="System-recorded timeline of creation, permitted edits, status transitions, and moderation."
        footer={
          <Button variant="secondary" onClick={() => setAuditTarget(null)}>
            Close
          </Button>
        }
      >
        <ActivityTimeline
          items={auditTarget?.auditHistory || []}
          title=""
          emptyMessage="No audit history events recorded for this listing yet."
        />
      </Modal>
    </PortalLayout>
  );
};

export default ManageListingsPage;
