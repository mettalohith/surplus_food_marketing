import { useCallback, useEffect, useState } from 'react';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import ConfirmDialog from '../../components/ConfirmDialog';
import adminService from '../../services/adminService';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, resolveAssetUrl } from '../../services/api';
import { FALLBACK_FOOD_IMAGE, formatCurrency, formatDateTime } from '../../utils/formatters';

export const ListingManagementPage = () => {
  const { showToast } = useToast();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removeReason, setRemoveReason] = useState('');
  const [removing, setRemoving] = useState(false);

  const loadListings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminService.getListings({ limit: 50 });
      setListings(res.data?.listings || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load food listings.'));
    } finally {
      setLoading(false);
    }
  }, []);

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
                      {item.listingType === 'donation' ? (
                        <span className="px-2 py-0.5 rounded-full bg-donation-highlight text-on-donation-highlight font-label text-label-sm">
                          Free Donation
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-discount-highlight text-on-discount-highlight font-label text-label-sm">
                          Discounted
                        </span>
                      )}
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
                      <span className="px-2 py-0.5 rounded-full bg-surface-container font-label text-label-sm capitalize">
                        {item.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-gutter-md py-3">
                      {item.status !== 'removed' && (
                        <button
                          type="button"
                          onClick={() => setRemoveTarget(item)}
                          className="px-2.5 py-1 rounded border border-error text-error font-label text-label-sm hover:bg-error-container"
                        >
                          Remove
                        </button>
                      )}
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
    </PortalLayout>
  );
};

export default ListingManagementPage;
