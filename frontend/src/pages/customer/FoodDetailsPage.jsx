import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import { useLanguage } from '../../context/LanguageContext';
import { useLocationContext } from '../../context/LocationContext';
import locationService from '../../services/locationService';
import CustomerLayout from '../../layouts/CustomerLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import ConfirmDialog from '../../components/ConfirmDialog';
import ReportIssueModal from '../../components/ReportIssueModal';
import OpenStreetMapPreview from '../../components/OpenStreetMapPreview';
import { Breadcrumbs, StatusBadge } from '../../components/ui';
import foodService from '../../services/foodService';
import reviewService from '../../services/reviewService';
import aiService from '../../services/aiService';
import marketplacePlusService from '../../services/marketplacePlusService';
import { extractErrorMessage, resolveAssetUrl } from '../../services/api';
import {
  FALLBACK_FOOD_IMAGE,
  formatCurrency,
  formatDateTime,
  formatDiscountPercent,
  formatTimeAgo,
  getListingTemporalState,
} from '../../utils/formatters';

export const FoodDetailsPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { addItem, replaceCartWithItem } = useCart();
  const { showToast } = useToast();
  const { language } = useLanguage();
  const { currentCoords, detectLiveLocation } = useLocationContext();

  const [listing, setListing] = useState(null);
  const [routeEta, setRouteEta] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [conflictDialog, setConflictDialog] = useState(false);
  const [buyAfterReplace, setBuyAfterReplace] = useState(false);

  // Smart Translation, Group Ordering, Waitlist
  const [translated, setTranslated] = useState(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [joiningWaitlist, setJoiningWaitlist] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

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

  useEffect(() => {
    const destCoords = listing?.location?.coordinates || listing?.restaurantId?.location?.coordinates;
    if (!Array.isArray(currentCoords) || !Array.isArray(destCoords)) {
      setRouteEta(null);
      return;
    }
    locationService.getRouteEstimate(currentCoords, destCoords).then(setRouteEta);
  }, [currentCoords, listing]);

  const handleTranslate = async () => {
    if (!listing) return;
    const targetLang = language === 'en' ? 'te' : language;
    setTranslating(true);
    try {
      const res = await aiService.translate({
        foodName: listing.foodName,
        description: listing.description,
        targetLanguage: targetLang,
      });
      setTranslated(res.data);
      setShowOriginal(false);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Translation unavailable.'), 'error');
    } finally {
      setTranslating(false);
    }
  };

  const handleStartGroupOrder = async () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    setCreatingGroup(true);
    try {
      const res = await marketplacePlusService.createGroupOrder({
        foodListingId: listing._id,
        quantity: qty,
      });
      showToast('Community group order started!', 'success');
      navigate(`/group-orders/${res.data?.groupOrder?.groupCode}`);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to start group order.'), 'error');
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleJoinWaitlist = async () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    setJoiningWaitlist(true);
    try {
      await marketplacePlusService.joinWaitlist({
        foodListingId: listing._id,
        requestedQuantity: qty,
      });
      showToast('Added to reservation waitlist! We will notify you if stock opens up.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not join waitlist.'), 'error');
    } finally {
      setJoiningWaitlist(false);
    }
  };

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
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <Breadcrumbs
            items={[
              { label: 'Home', to: '/' },
              {
                label: listing.listingType === 'donation' ? 'Free Donations' : 'Explore Food',
                to: listing.listingType === 'donation' ? '/donations' : '/explore',
              },
              { label: listing.foodName },
            ]}
          />
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="inline-flex items-center gap-1 text-label-sm font-label text-error hover:underline"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                flag
              </span>
              <span>Report Suspicious Listing</span>
            </button>
          )}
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
              <OpenStreetMapPreview
                coords={listing.location?.coordinates || restaurant.location?.coordinates}
                label={restaurant.restaurantName || 'Pickup Location'}
                heightClass="h-44"
              />
              <div className="p-gutter-sm rounded-md bg-surface-container border border-outline-variant flex flex-wrap items-center justify-between text-on-surface-variant gap-gutter-xs">
                {routeEta ? (
                  <span className="text-label-sm font-label text-primary">
                    OSRM route: {routeEta.distanceKm} km (~{routeEta.durationMinutes} min drive)
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={detectLiveLocation}
                    className="text-label-sm font-label text-primary hover:underline"
                  >
                    Detect my live GPS for distance &amp; travel ETA
                  </button>
                )}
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
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
                    {translated && !showOriginal ? translated.foodName : listing.foodName}
                  </h1>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={translating}
                      onClick={handleTranslate}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-outline-variant text-label-sm font-label hover:bg-surface-container"
                    >
                      <span className="material-symbols-outlined text-title-sm">translate</span>
                      {translating
                        ? 'Translating...'
                        : `Translate (${language === 'en' ? 'TE' : language.toUpperCase()})`}
                    </button>
                    {translated && (
                      <button
                        type="button"
                        onClick={() => setShowOriginal((v) => !v)}
                        className="text-label-sm font-label text-primary hover:underline"
                      >
                        {showOriginal ? 'Show Translation' : 'View Original'}
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-body-md text-on-surface-variant">
                  Prepared by <strong className="text-on-surface">{restaurant.restaurantName}</strong>
                </p>
                {listing.isMysteryBox && (
                  <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-discount-highlight text-on-discount-highlight font-label text-label-sm">
                    Surprise Food Box • Estimated contents: {listing.estimatedContents?.join(', ') || 'Assorted daily surplus'}
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-gutter-md tabular-nums">
                {listing.listingType === 'donation' ? (
                  <>
                    <span className="font-display text-headline-lg text-primary">Free (₹0)</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-donation-highlight text-on-donation-highlight font-label text-label-sm">
                      NGO Donation Channel
                    </span>
                  </>
                ) : (
                  <>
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
                  </>
                )}
              </div>

              <p className="text-body-md text-on-surface-variant">
                {translated && !showOriginal ? translated.description : listing.description}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm pt-gutter-sm border-t border-outline-variant text-body-sm">
                <div className="bg-surface-container-low p-gutter-sm rounded border border-outline-variant">
                  <span className="text-on-surface-variant block">
                    Prepared At{' '}
                    <span className="text-[11px]">
                      {listing.isDemo ? '(Simulated Demo Data)' : '(Self-reported by kitchen)'}
                    </span>
                  </span>
                  <span className="font-semibold text-on-surface">
                    {formatDateTime(listing.preparedAt || listing.preparationDateTime)}
                  </span>
                </div>
                <div className="bg-surface-container-low p-gutter-sm rounded border border-outline-variant">
                  <span className="text-on-surface-variant block">
                    Listed At{' '}
                    <span className="text-[11px]">
                      ({formatTimeAgo(listing.listedAt || listing.createdAt) || 'Server-recorded UTC'})
                    </span>
                  </span>
                  <span className="font-semibold text-on-surface">
                    {formatDateTime(listing.listedAt || listing.createdAt)}
                  </span>
                </div>
                <div className="bg-warning-container p-gutter-sm rounded border border-accent/40">
                  <span className="text-on-warning-container block">
                    Pickup Deadline ({getListingTemporalState(listing).countdownText})
                  </span>
                  <span className="font-semibold text-on-warning-container">
                    {formatDateTime(listing.expiresAt || listing.pickupDeadline)}
                  </span>
                </div>
                <div className="bg-surface-container-low p-gutter-sm rounded border border-outline-variant">
                  <span className="text-on-surface-variant block">Available From &amp; Best Before</span>
                  <span className="font-semibold text-on-surface block">
                    From {formatDateTime(listing.availableFrom || listing.pickupStartTime)}
                  </span>
                  <span className="text-label-sm text-on-surface-variant block">
                    Best before {formatDateTime(listing.bestBefore || listing.pickupDeadline)} •{' '}
                    {listing.storageInstructions || 'Keep refrigerated or consume immediately.'}
                  </span>
                </div>
                <div className="bg-surface-container-low p-gutter-sm rounded border border-outline-variant sm:col-span-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-on-surface-variant block">Declared Allergens</span>
                    <span className="font-semibold text-on-surface">
                      {listing.allergens?.length ? listing.allergens.join(', ') : 'None declared'}
                    </span>
                  </div>
                  {restaurant.verificationStatus === 'verified' && restaurant.foodSafetyLicenseNumber ? (
                    <StatusBadge
                      status="verified"
                      label={`FSSAI Verified Kitchen (${restaurant.foodSafetyLicenseNumber})`}
                      icon="verified"
                    />
                  ) : restaurant.verificationStatus === 'demo_verified' ? (
                    <StatusBadge
                      status="demo_verified"
                      label="Demo Verified (Prototype)"
                      icon="check_circle"
                    />
                  ) : (
                    <StatusBadge
                      status="pending"
                      label="Verification Pending"
                      icon="schedule"
                    />
                  )}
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
                <div className="flex flex-col gap-gutter-sm pt-gutter-sm">
                  <div className="flex flex-wrap items-center gap-gutter-md">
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

                  {(!isAuthenticated || user?.role === 'customer') && (
                    <button
                      type="button"
                      disabled={creatingGroup}
                      onClick={handleStartGroupOrder}
                      className="w-full inline-flex items-center justify-center gap-2 border border-outline-variant py-2.5 rounded font-label text-label-md text-on-surface hover:bg-surface-container"
                    >
                      <span className="material-symbols-outlined text-title-md text-primary">groups</span>
                      {creatingGroup ? 'Creating Group Order...' : 'Start Community Group Order'}
                    </button>
                  )}
                </div>
              ) : listing.listingType === 'donation' ? (
                <div className="p-gutter-md rounded-lg bg-donation-highlight/40 border border-primary/20 text-body-sm text-on-surface flex flex-col gap-gutter-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">
                      Free food donation reserved for verified NGOs, orphanages, and shelters (
                      {listing.intendedRecipientType || 'All Verified NGOs & Shelters'}).
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-gutter-sm">
                    {user?.role === 'ngo' ? (
                      <Link
                        to={`/ngo/donations/${listing._id}`}
                        className="px-gutter-lg py-2.5 rounded bg-primary text-on-primary font-label text-label-md hover:bg-on-primary-container transition-colors"
                      >
                        Request Free Donation
                      </Link>
                    ) : (
                      <>
                        <Link
                          to="/login"
                          className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-on-primary-container transition-colors"
                        >
                          Sign in as Verified NGO
                        </Link>
                        <Link
                          to="/donations"
                          className="px-gutter-md py-2 rounded border border-outline-variant bg-surface font-label text-label-md text-on-surface hover:bg-surface-container"
                        >
                          Browse All Donations
                        </Link>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-gutter-sm rounded bg-surface-container text-body-sm font-medium text-on-surface-variant flex flex-wrap items-center justify-between gap-2">
                  <span>Currently fully reserved or unavailable for immediate ordering.</span>
                  {(!isAuthenticated || user?.role === 'customer') && (
                    <button
                      type="button"
                      disabled={joiningWaitlist}
                      onClick={handleJoinWaitlist}
                      className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-sm"
                    >
                      {joiningWaitlist ? 'Joining...' : 'Join Reservation Waitlist'}
                    </button>
                  )}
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
      <ReportIssueModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        relatedListingId={listing._id}
        title={`Report Listing: ${listing.foodName}`}
      />
    </CustomerLayout>
  );
};

export default FoodDetailsPage;
