import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SpotlightCard from './reactbits/SpotlightCard';
import { StatusBadge } from './ui';
import { resolveAssetUrl } from '../services/api';
import {
  FALLBACK_FOOD_IMAGE,
  calculateDistanceKm,
  formatCurrency,
  formatDiscountPercent,
  formatTime,
  formatTimeAgo,
  getListingTemporalState,
} from '../utils/formatters';

export const FoodCard = ({
  listing,
  userCoords,
  actionLabel = 'View Details',
  to,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const isDonation = listing.listingType === 'donation';
  const restaurant =
    listing.restaurantId && typeof listing.restaurantId === 'object' ? listing.restaurantId : {};
  const discountPct = formatDiscountPercent(listing.originalPrice, listing.discountedPrice);
  const savings =
    !isDonation && listing.originalPrice > listing.discountedPrice
      ? listing.originalPrice - listing.discountedPrice
      : 0;
  const distanceKm = calculateDistanceKm(
    userCoords,
    listing.location?.coordinates || restaurant.location?.coordinates
  );
  const temporal = getListingTemporalState(listing, nowMs);
  const isUnavailable =
    temporal.isExpired ||
    listing.quantityAvailable <= 0 ||
    ['expired', 'removed', 'suspended', 'completed', 'paused'].includes(listing.status);

  const detailRoute = to || `/food/${listing._id}`;

  return (
    <SpotlightCard
      theme="light"
      spotlightColor={isDonation ? '#16865A' : '#F2B84B'}
      intensity={0.22}
      borderGlow={0.55}
      spotlightSize={220}
      className="!p-0 !rounded-lg bg-surface border border-outline-variant shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between h-full"
    >
      <div>
        <div className="relative h-44 bg-surface-container overflow-hidden">
          <img
            src={resolveAssetUrl(listing.foodImage, FALLBACK_FOOD_IMAGE)}
            onError={(e) => {
              e.currentTarget.src = FALLBACK_FOOD_IMAGE;
            }}
            alt={listing.foodName}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.03]"
          />
          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
            {isDonation ? (
              <span className="bg-primary-forest text-electric-lime px-2.5 py-1 rounded-full font-label text-label-sm shadow-sm">
                FREE DONATION
              </span>
            ) : (
              <span className="bg-discount-highlight text-on-discount-highlight border border-accent/40 px-2.5 py-1 rounded-full font-label text-label-sm shadow-sm">
                {discountPct > 0 ? `${discountPct}% OFF` : 'DISCOUNTED'}
              </span>
            )}
            {listing.isMysteryBox && (
              <span className="bg-surface/95 text-primary-forest px-2.5 py-1 rounded-full font-label text-label-sm shadow-sm">
                Surprise Box
              </span>
            )}
            {listing.isDemo && (
              <span
                title="Seeded prototype schedule — not an official preparation verification"
                className="bg-info-container/95 text-on-info-container px-2.5 py-1 rounded-full font-label text-label-sm shadow-sm"
              >
                Demo Data
              </span>
            )}
          </div>
          {listing.foodSafetyDeclaration?.declaredByRestaurant && (
            <span
              title="Verified partner kitchen with self-declared food safety disclosure"
              className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full sg-glass text-primary-forest text-label-sm font-label shadow-sm"
            >
              <span className="material-symbols-outlined text-[13px] text-primary" aria-hidden="true">
                verified
              </span>
              <span>Declared</span>
            </span>
          )}
        </div>

        <div className="p-gutter-md flex flex-col gap-2">
          <div className="flex items-start justify-between gap-gutter-sm">
            <div className="min-w-0">
              <h3 className="font-headline text-title-md text-on-surface truncate">
                {listing.foodName}
              </h3>
              <p className="text-body-sm text-on-surface-variant truncate">
                {restaurant.restaurantName || 'Verified Kitchen'}
              </p>
            </div>
            {isDonation ? (
              <div className="text-right shrink-0">
                <span className="font-headline text-title-lg text-primary block">₹0</span>
                <span className="text-label-sm text-on-surface-variant">NGO Free</span>
              </div>
            ) : (
              <div className="text-right tabular-nums shrink-0">
                {listing.originalPrice > 0 && (
                  <span className="text-body-sm text-on-surface-variant line-through block">
                    {formatCurrency(listing.originalPrice)}
                  </span>
                )}
                <span className="font-headline text-title-lg text-primary block">
                  {formatCurrency(listing.discountedPrice)}
                </span>
                {savings > 0 && (
                  <span className="text-label-sm text-primary-forest font-label">
                    Save {formatCurrency(savings)}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-label-sm">
            <StatusBadge status={temporal.statusKey} label={temporal.label} />
            <span className="px-2 py-0.5 rounded bg-surface-container text-on-surface-variant capitalize">
              {listing.category || 'meals'}
            </span>
            {listing.allergens?.length > 0 && (
              <span
                title={`Declared allergens: ${listing.allergens.join(', ')}`}
                className="px-2 py-0.5 rounded bg-warning-container/70 text-on-warning-container truncate max-w-[160px]"
              >
                Allergens: {listing.allergens.slice(0, 2).join(', ')}
                {listing.allergens.length > 2 ? '…' : ''}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1 text-label-sm text-on-surface-variant pt-1">
            <span>
              Prepared {formatTime(temporal.preparedAt)}
            </span>
            <span>
              Listed {formatTimeAgo(temporal.listedAt)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1 text-body-sm text-on-surface-variant pt-2 border-t border-outline-variant">
            <span className="font-medium text-on-surface">
              {listing.quantityAvailable} {listing.quantityUnit || 'left'}
              {distanceKm !== null ? ` • ~${distanceKm} km away` : ''}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px] text-warning" aria-hidden="true">
                schedule
              </span>
              By {formatTime(temporal.pickupDeadline)}
              {temporal.countdownText ? ` (${temporal.countdownText})` : ''}
            </span>
          </div>
        </div>
      </div>

      <div className="px-gutter-md pb-gutter-md">
        {isUnavailable ? (
          <div className="w-full py-2.5 rounded bg-surface-container text-on-surface-variant text-center font-label text-label-md">
            <StatusBadge status={listing.status} label="Currently Unavailable" />
          </div>
        ) : (
          <Link
            to={detailRoute}
            className={`w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded font-label text-label-md transition-colors ${
              isDonation
                ? 'bg-primary-forest text-warm-ivory hover:bg-primary'
                : 'bg-primary text-on-primary hover:bg-primary-forest'
            }`}
          >
            <span>{actionLabel}</span>
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              arrow_forward
            </span>
          </Link>
        )}
      </div>
    </SpotlightCard>
  );
};

export default FoodCard;
