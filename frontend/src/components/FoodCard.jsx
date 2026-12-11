import { Link } from 'react-router-dom';
import { resolveAssetUrl } from '../services/api';
import {
  FALLBACK_FOOD_IMAGE,
  calculateDistanceKm,
  formatCurrency,
  formatDiscountPercent,
  formatTime,
} from '../utils/formatters';

export const FoodCard = ({
  listing,
  userCoords,
  actionLabel = 'View Details',
  to,
}) => {
  const isDonation = listing.listingType === 'donation';
  const restaurant = listing.restaurantId && typeof listing.restaurantId === 'object'
    ? listing.restaurantId
    : {};
  const discountPct = formatDiscountPercent(listing.originalPrice, listing.discountedPrice);
  const distanceKm = calculateDistanceKm(
    userCoords,
    listing.location?.coordinates || restaurant.location?.coordinates
  );

  const detailRoute =
    to || (isDonation ? `/ngo/donations/${listing._id}` : `/food/${listing._id}`);

  return (
    <article className="bg-surface border border-outline-variant rounded-lg overflow-hidden shadow-sm flex flex-col justify-between">
      <div>
        <div className="relative h-44 bg-surface-container">
          <img
            src={resolveAssetUrl(listing.foodImage, FALLBACK_FOOD_IMAGE)}
            onError={(e) => {
              e.currentTarget.src = FALLBACK_FOOD_IMAGE;
            }}
            alt={listing.foodName}
            className="w-full h-full object-cover"
          />
          {isDonation ? (
            <span className="absolute top-3 left-3 bg-donation-highlight text-on-donation-highlight px-2.5 py-1 rounded-full font-label text-label-sm">
              FREE DONATION
            </span>
          ) : (
            <span className="absolute top-3 left-3 bg-discount-highlight text-on-discount-highlight px-2.5 py-1 rounded-full font-label text-label-sm">
              {discountPct > 0 ? `${discountPct}% OFF` : 'DISCOUNTED'}
            </span>
          )}
        </div>

        <div className="p-gutter-md">
          <div className="flex items-start justify-between gap-gutter-sm">
            <div className="min-w-0">
              <h3 className="font-headline text-title-lg text-on-surface truncate">
                {listing.foodName}
              </h3>
              <p className="text-body-sm text-on-surface-variant truncate">
                {restaurant.restaurantName || 'Verified Kitchen'}
              </p>
            </div>
            {isDonation ? (
              <div className="text-right shrink-0">
                <span className="font-headline text-title-lg text-primary">Free</span>
              </div>
            ) : (
              <div className="text-right tabular-nums shrink-0">
                {listing.originalPrice > 0 && (
                  <span className="text-body-sm text-on-surface-variant line-through block">
                    {formatCurrency(listing.originalPrice)}
                  </span>
                )}
                <span className="font-headline text-title-lg text-primary">
                  {formatCurrency(listing.discountedPrice)}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-body-sm text-on-surface-variant mt-gutter-sm pt-gutter-sm border-t border-outline-variant">
            <span>
              {listing.quantityAvailable} {listing.quantityUnit || 'left'}
              {distanceKm !== null ? ` • ${distanceKm} km` : ''}
            </span>
            <span>Pickup by {formatTime(listing.pickupDeadline)}</span>
          </div>
        </div>
      </div>

      <div className="px-gutter-md pb-gutter-md">
        <Link
          to={detailRoute}
          className="w-full inline-flex items-center justify-center bg-primary text-on-primary py-2.5 rounded font-label text-label-lg hover:bg-on-primary-container transition-colors"
        >
          {actionLabel}
        </Link>
      </div>
    </article>
  );
};

export default FoodCard;
