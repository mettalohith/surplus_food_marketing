import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import CustomerLayout from '../../layouts/CustomerLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import ConfirmDialog from '../../components/ConfirmDialog';
import foodService from '../../services/foodService';
import reviewService from '../../services/reviewService';
import { extractErrorMessage, resolveAssetUrl } from '../../services/api';
import {
  FALLBACK_FOOD_IMAGE,
  formatCurrency,
  formatDateTime,
  formatDiscountPercent,
} from '../../utils/formatters';

export const FoodDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { addItem, replaceCartWithItem } = useCart();
  const { showToast } = useToast();

  const [listing, setListing] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [conflictDialog, setConflictDialog] = useState(false);
  const [buyAfterReplace, setBuyAfterReplace] = useState(false);

  const loadDetails = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await foodService.getById(id);
      const item = res.data?.listing;
      setListing(item);
      if (item?.restaurantId?._id) {
        try {
          const revRes = await reviewService.getByRestaurant(item.restaurantId._id, { limit: 10 });
          setReviews(revRes.data?.reviews || []);
        } catch {
          setReviews([]);
        }
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load food listing details.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetails();
  }, [loadDetails]);

  const handleAdd = (goCheckout = false) => {
    if (!listing) return;
    if (isAuthenticated && user?.role !== 'customer') {
      showToast('Only customer accounts can purchase discounted meals.', 'warning');
      return;
    }

    const res = addItem(listing, qty);
    if (res.conflict) {
      setBuyAfterReplace(goCheckout);
      setConflictDialog(true);
      return;
    }
    if (!res.ok) {
      showToast(res.reason, 'error');
      return;
    }

    showToast(`Added ${qty} × ${listing.foodName} to cart.`, 'success');
    if (goCheckout) {
      navigate(isAuthenticated ? '/checkout' : '/login');
    }
  };

  if (loading) {
    return (
      <CustomerLayout>
        <LoadingSpinner label="Loading meal details..." />
      </CustomerLayout>
    );
  }

  if (error || !listing) {
    return (
      <CustomerLayout>
        <div className="max-w-3xl mx-auto px-gutter-md py-gutter-xl">
          <ErrorBanner message={error || 'Listing not found.'} onRetry={loadDetails} />
        </div>
      </CustomerLayout>
    );
  }

  const restaurant = listing.restaurantId || {};
  const discountPct = formatDiscountPercent(listing.originalPrice, listing.discountedPrice);
  const savedAmount = Math.max(0, (listing.originalPrice || 0) - (listing.discountedPrice || 0));

  return (
    <CustomerLayout>
      <div className="max-w-7xl w-full mx-auto px-gutter-md lg:px-gutter-lg py-gutter-lg flex flex-col gap-gutter-xl">
        <div className="flex items-center gap-gutter-sm">
          <Link
            to="/explore"
            aria-label="Back to Explore Food"
            className="w-10 h-10 rounded-full border border-outline-variant bg-surface flex items-center justify-center text-on-surface hover:bg-surface-container"
          >
            <span className="material-symbols-outlined">arrow_back</span>
          </Link>
          <span className="font-headline text-title-lg text-on-surface">Food Details</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          {/* Left: Food Image & Pickup Location */}
          <div className="lg:col-span-6 flex flex-col gap-gutter-md">
            <div className="relative rounded-xl overflow-hidden border border-outline-variant bg-surface">
              <img
                src={resolveAssetUrl(listing.foodImage, FALLBACK_FOOD_IMAGE)}
                onError={(e) => {
                  e.currentTarget.src = FALLBACK_FOOD_IMAGE;
                }}
                alt={listing.foodName}
                className="w-full h-80 sm:h-96 object-cover"
              />
              {discountPct > 0 && (
                <span className="absolute top-4 left-4 bg-discount-highlight text-on-discount-highlight px-3 py-1 rounded-full font-label text-label-md">
                  {discountPct}% OFF
                </span>
              )}
            </div>

            <div className="bg-surface border border-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-md text-on-surface">Pickup Location</h2>
                <span className="text-body-sm text-primary font-medium">
                  {restaurant.openingHours || 'Open for Pickup'}
                </span>
              </div>
              <p className="text-body-sm text-on-surface-variant">
                {restaurant.restaurantName} — {restaurant.address}
              </p>
              <div className="h-28 rounded-md bg-surface-container border border-outline-variant flex flex-col items-center justify-center text-on-surface-variant gap-gutter-xs">
                <span className="material-symbols-outlined text-headline-md text-primary" aria-hidden="true">
                  location_on
                </span>
                <span className="text-body-sm font-medium">{restaurant.address}</span>
              </div>
            </div>
          </div>

          {/* Right: Details, Food Safety & Purchase Actions */}
          <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
            <div className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <span className="px-2.5 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-sm capitalize">
                  {listing.category} • {listing.quantityAvailable} {listing.quantityUnit} available
                </span>
                <span className="text-body-sm text-on-surface-variant">
                  ★ {restaurant.rating || 'New'} ({reviews.length} reviews)
                </span>
              </div>

              <div>
                <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
                  {listing.foodName}
                </h1>
                <p className="text-body-md text-on-surface-variant">
                  Prepared by <strong className="text-on-surface">{restaurant.restaurantName}</strong>
                </p>
              </div>

              <div className="flex items-baseline gap-gutter-md tabular-nums">
                <span className="font-display text-headline-lg text-primary">
                  {formatCurrency(listing.discountedPrice)}
                </span>
                {listing.originalPrice > 0 && (
                  <span className="text-title-lg text-on-surface-variant line-through">
                    {formatCurrency(listing.originalPrice)}
                  </span>
                )}
                {savedAmount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-discount-highlight text-on-discount-highlight font-label text-label-sm">
                    Save {formatCurrency(savedAmount)} ({discountPct}%)
                  </span>
                )}
              </div>

              <p className="text-body-md text-on-surface-variant">{listing.description}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm pt-gutter-sm border-t border-outline-variant text-body-sm">
                <div className="bg-surface-container-low p-gutter-sm rounded">
                  <span className="text-on-surface-variant block">Preparation Date &amp; Time</span>
                  <span className="font-semibold text-on-surface">
                    {formatDateTime(listing.preparationDateTime)}
                  </span>
                </div>
                <div className="bg-warning-container p-gutter-sm rounded">
                  <span className="text-on-warning-container block">Pickup Deadline</span>
                  <span className="font-semibold text-on-warning-container">
                    {formatDateTime(listing.pickupDeadline)}
                  </span>
                </div>
                <div className="bg-surface-container-low p-gutter-sm rounded">
                  <span className="text-on-surface-variant block">Storage Information</span>
                  <span className="font-semibold text-on-surface">
                    {listing.storageInstructions || 'Keep refrigerated or consume immediately.'}
                  </span>
                </div>
                <div className="bg-surface-container-low p-gutter-sm rounded">
                  <span className="text-on-surface-variant block">Allergens</span>
                  <span className="font-semibold text-on-surface">
                    {listing.allergens?.length ? listing.allergens.join(', ') : 'None declared'}
                  </span>
                </div>
              </div>

              {listing.ingredients?.length > 0 && (
                <div className="text-body-sm text-on-surface-variant">
                  <strong className="text-on-surface">Ingredients:</strong>{' '}
                  {listing.ingredients.join(', ')}
                </div>
              )}

              <div className="bg-info-container text-on-info-container rounded-md p-gutter-sm flex items-start gap-gutter-sm text-body-sm">
                <span className="material-symbols-outlined text-title-md shrink-0 mt-0.5" aria-hidden="true">
                  info
                </span>
                <span>
                  {restaurant.restaurantName} is solely responsible for accurate food information,
                  allergen disclosure, and safe handling within the declared pickup window.
                </span>
              </div>

              {listing.listingType === 'discounted' && listing.quantityAvailable > 0 ? (
                <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-sm">
                  <div className="inline-flex items-center border border-outline-variant rounded">
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      className="w-10 h-10 flex items-center justify-center text-on-surface hover:bg-surface-container"
                      aria-label="Decrease quantity"
                    >
                      −
                    </button>
                    <span className="w-10 text-center font-label text-label-lg tabular-nums">
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setQty((q) => Math.min(listing.quantityAvailable, q + 1))
                      }
                      className="w-10 h-10 flex items-center justify-center text-on-surface hover:bg-surface-container"
                      aria-label="Increase quantity"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAdd(false)}
                    className="flex-1 inline-flex items-center justify-center gap-gutter-sm border border-primary text-primary py-3 px-gutter-md rounded font-label text-label-lg hover:bg-primary-container transition-colors"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      add_shopping_cart
                    </span>
                    <span>Add to Cart</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAdd(true)}
                    className="flex-1 inline-flex items-center justify-center bg-primary text-on-primary py-3 px-gutter-md rounded font-label text-label-lg hover:bg-on-primary-container transition-colors"
                  >
                    Buy Now
                  </button>
                </div>
              ) : (
                <div className="p-gutter-sm rounded bg-surface-container text-body-sm font-medium text-on-surface-variant">
                  {listing.listingType === 'donation'
                    ? 'This listing is reserved for verified NGO donations.'
                    : 'Currently unavailable for ordering.'}
                </div>
              )}
            </div>

            {/* Restaurant Reviews */}
            <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-lg text-on-surface">Restaurant Reviews</h2>
                <span className="font-label text-label-md text-primary">
                  {restaurant.rating || 0} ★ ({reviews.length})
                </span>
              </div>

              {reviews.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">
                  No customer reviews yet for this restaurant.
                </p>
              ) : (
                <div className="divide-y divide-outline-variant">
                  {reviews.map((rev) => (
                    <div key={rev._id} className="py-gutter-sm">
                      <div className="flex justify-between text-body-sm">
                        <strong className="text-on-surface">
                          {rev.customerId?.name || 'Customer'}
                        </strong>
                        <span className="text-on-surface-variant">{rev.rating} ★</span>
                      </div>
                      {rev.comment && (
                        <p className="text-body-sm text-on-surface-variant mt-gutter-xs">
                          {rev.comment}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={conflictDialog}
        title="Replace Cart Items?"
        message="Your cart currently contains items from another restaurant. Orders can only contain items from one restaurant at a time. Replace your cart with this item?"
        confirmLabel="Replace Cart"
        onCancel={() => setConflictDialog(false)}
        onConfirm={() => {
          replaceCartWithItem(listing, qty);
          setConflictDialog(false);
          showToast(`Cart updated with ${listing.foodName}.`, 'success');
          if (buyAfterReplace) {
            navigate(isAuthenticated ? '/checkout' : '/login');
          }
        }}
      />
    </CustomerLayout>
  );
};

export default FoodDetailsPage;
