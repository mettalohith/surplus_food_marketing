import { Link } from 'react-router-dom';
import CustomerLayout from '../../layouts/CustomerLayout';
import EmptyState from '../../components/EmptyState';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { resolveAssetUrl } from '../../services/api';
import { FALLBACK_FOOD_IMAGE, formatCurrency, formatDateTime } from '../../utils/formatters';

export const ShoppingCartPage = () => {
  const { isAuthenticated } = useAuth();
  const {
    items,
    subtotal,
    originalTotal,
    savings,
    restaurantName,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();

  return (
    <CustomerLayout>
      <div className="max-w-6xl w-full mx-auto px-gutter-md lg:px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
              Shopping Cart
            </h1>
            {restaurantName && (
              <p className="text-body-sm text-on-surface-variant">
                Ordering from <strong className="text-on-surface">{restaurantName}</strong>
              </p>
            )}
          </div>
          {items.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="font-label text-label-md text-error hover:underline"
            >
              Clear Cart
            </button>
          )}
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon="shopping_bag"
            title="Your cart is empty"
            description="Browse surplus discounted meals from verified Vijayawada restaurants and add them to your cart."
            actionLabel="Explore Surplus Food"
            actionTo="/explore"
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            <div className="lg:col-span-8 flex flex-col gap-gutter-md">
              {items.map((item) => (
                <article
                  key={item.foodListingId}
                  className="bg-surface border border-outline-variant rounded-lg p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md shadow-sm"
                >
                  <div className="flex items-center gap-gutter-md">
                    <img
                      src={resolveAssetUrl(item.foodImage, FALLBACK_FOOD_IMAGE)}
                      onError={(e) => {
                        e.currentTarget.src = FALLBACK_FOOD_IMAGE;
                      }}
                      alt={item.foodName}
                      className="w-20 h-20 rounded-md object-cover border border-outline-variant shrink-0"
                    />
                    <div>
                      <h2 className="font-headline text-title-lg text-on-surface">{item.foodName}</h2>
                      <p className="text-body-sm text-on-surface-variant">
                        {formatCurrency(item.unitPrice)} / {item.quantityUnit}
                        {item.originalPrice > item.unitPrice && (
                          <span className="line-through ml-2">
                            {formatCurrency(item.originalPrice)}
                          </span>
                        )}
                      </p>
                      {item.pickupDeadline && (
                        <p className="text-body-sm text-on-warning-container mt-0.5">
                          Pickup by {formatDateTime(item.pickupDeadline)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-gutter-md">
                    <div className="inline-flex items-center border border-outline-variant rounded">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.foodListingId, item.quantity - 1)}
                        className="w-9 h-9 flex items-center justify-center hover:bg-surface-container"
                        aria-label="Decrease quantity"
                      >
                        −
                      </button>
                      <span className="w-9 text-center font-label text-label-md tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.foodListingId, item.quantity + 1)}
                        className="w-9 h-9 flex items-center justify-center hover:bg-surface-container"
                        aria-label="Increase quantity"
                      >
                        +
                      </button>
                    </div>

                    <span className="font-headline text-title-md text-on-surface tabular-nums min-w-[72px] text-right">
                      {formatCurrency(item.unitPrice * item.quantity)}
                    </span>

                    <button
                      type="button"
                      onClick={() => removeItem(item.foodListingId)}
                      aria-label={`Remove ${item.foodName}`}
                      className="text-on-surface-variant hover:text-error p-1.5"
                    >
                      <span className="material-symbols-outlined">delete</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <aside className="lg:col-span-4 bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
              <h2 className="font-headline text-title-lg text-on-surface">Price Breakdown</h2>
              <div className="flex flex-col gap-gutter-xs text-body-md border-b border-outline-variant pb-gutter-md tabular-nums">
                <div className="flex justify-between text-on-surface-variant">
                  <span>Original Value</span>
                  <span>{formatCurrency(originalTotal)}</span>
                </div>
                <div className="flex justify-between text-primary">
                  <span>Surplus Discount Savings</span>
                  <span>−{formatCurrency(savings)}</span>
                </div>
              </div>
              <div className="flex justify-between items-baseline tabular-nums">
                <span className="font-headline text-title-md text-on-surface">Estimated Total</span>
                <span className="font-display text-headline-md text-primary">
                  {formatCurrency(subtotal)}
                </span>
              </div>
              <p className="text-body-sm text-on-surface-variant">
                Final total is calculated and verified securely on the server at checkout.
              </p>
              <Link
                to={isAuthenticated ? '/checkout' : '/login'}
                state={!isAuthenticated ? { from: '/checkout' } : undefined}
                className="w-full inline-flex items-center justify-center bg-primary text-on-primary py-3 rounded font-label text-label-lg hover:bg-on-primary-container transition-colors"
              >
                {isAuthenticated ? 'Proceed to Checkout' : 'Login to Checkout'}
              </Link>
            </aside>
          </div>
        )}
      </div>
    </CustomerLayout>
  );
};

export default ShoppingCartPage;
