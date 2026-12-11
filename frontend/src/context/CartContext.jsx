import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const CartContext = createContext(null);
const CART_STORAGE_KEY = 'surplusguard_cart_v1';

const readStoredCart = () => {
  try {
    const raw = sessionStorage.getItem(CART_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

export const CartProvider = ({ children }) => {
  const [items, setItems] = useState(readStoredCart);

  useEffect(() => {
    try {
      sessionStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota issues
    }
  }, [items]);

  const addItem = useCallback((listing, quantity = 1) => {
    if (!listing || listing.listingType !== 'discounted') {
      return { ok: false, reason: 'Only discounted food listings can be added to the cart.' };
    }

    const restObj = listing.restaurantId && typeof listing.restaurantId === 'object'
      ? listing.restaurantId
      : { _id: listing.restaurantId, restaurantName: 'Partner Restaurant' };

    let result = { ok: true };

    setItems((prev) => {
      if (prev.length > 0 && prev[0].restaurantId !== restObj._id) {
        result = {
          ok: false,
          conflict: true,
          reason: `Your cart contains items from ${prev[0].restaurantName}. Clear cart first to order from ${restObj.restaurantName}.`,
        };
        return prev;
      }

      const existingIdx = prev.findIndex((i) => i.foodListingId === listing._id);
      if (existingIdx >= 0) {
        const nextQty = Math.min(
          listing.quantityAvailable,
          prev[existingIdx].quantity + quantity
        );
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          quantity: nextQty,
          maxQuantity: listing.quantityAvailable,
        };
        return updated;
      }

      return [
        ...prev,
        {
          foodListingId: listing._id,
          foodName: listing.foodName,
          foodImage: listing.foodImage,
          unitPrice: listing.discountedPrice,
          originalPrice: listing.originalPrice,
          quantity: Math.min(listing.quantityAvailable, Math.max(1, quantity)),
          maxQuantity: listing.quantityAvailable,
          quantityUnit: listing.quantityUnit || 'portions',
          pickupDeadline: listing.pickupDeadline,
          restaurantId: restObj._id,
          restaurantName: restObj.restaurantName,
          restaurantAddress: restObj.address || '',
        },
      ];
    });

    return result;
  }, []);

  const replaceCartWithItem = useCallback((listing, quantity = 1) => {
    const restObj = listing.restaurantId && typeof listing.restaurantId === 'object'
      ? listing.restaurantId
      : { _id: listing.restaurantId, restaurantName: 'Partner Restaurant' };

    setItems([
      {
        foodListingId: listing._id,
        foodName: listing.foodName,
        foodImage: listing.foodImage,
        unitPrice: listing.discountedPrice,
        originalPrice: listing.originalPrice,
        quantity: Math.min(listing.quantityAvailable, Math.max(1, quantity)),
        maxQuantity: listing.quantityAvailable,
        quantityUnit: listing.quantityUnit || 'portions',
        pickupDeadline: listing.pickupDeadline,
        restaurantId: restObj._id,
        restaurantName: restObj.restaurantName,
        restaurantAddress: restObj.address || '',
      },
    ]);
  }, []);

  const updateQuantity = useCallback((foodListingId, quantity) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.foodListingId !== foodListingId));
      return;
    }
    setItems((prev) =>
      prev.map((item) =>
        item.foodListingId === foodListingId
          ? { ...item, quantity: Math.min(item.maxQuantity || 99, quantity) }
          : item
      )
    );
  }, []);

  const removeItem = useCallback((foodListingId) => {
    setItems((prev) => prev.filter((i) => i.foodListingId !== foodListingId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const summary = useMemo(() => {
    const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
    const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
    const originalTotal = items.reduce(
      (sum, i) => sum + (i.originalPrice || i.unitPrice) * i.quantity,
      0
    );
    const savings = Math.max(0, originalTotal - subtotal);
    return {
      itemCount,
      subtotal: Number(subtotal.toFixed(2)),
      originalTotal: Number(originalTotal.toFixed(2)),
      savings: Number(savings.toFixed(2)),
      restaurantName: items[0]?.restaurantName || '',
      restaurantAddress: items[0]?.restaurantAddress || '',
      earliestDeadline: items.reduce((earliest, i) => {
        if (!i.pickupDeadline) return earliest;
        if (!earliest) return i.pickupDeadline;
        return new Date(i.pickupDeadline) < new Date(earliest) ? i.pickupDeadline : earliest;
      }, null),
    };
  }, [items]);

  return (
    <CartContext.Provider
      value={{
        items,
        ...summary,
        addItem,
        replaceCartWithItem,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
};
