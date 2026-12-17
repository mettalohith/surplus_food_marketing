import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import orderService from '../../services/orderService';
import marketplacePlusService from '../../services/marketplacePlusService';
import { extractErrorMessage } from '../../services/api';
import { formatCurrency, formatDateTime, formatTime } from '../../utils/formatters';
import ErrorBanner from '../../components/ErrorBanner';
import { Input, Button, Alert } from '../../components/ui';

export const CheckoutPage = () => {
  const { user } = useAuth();
  const { items, subtotal, originalTotal, savings, restaurantName, restaurantAddress, earliestDeadline, clearCart } =
    useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [paymentMethod, setPaymentMethod] = useState('cash_on_pickup');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const pickupSlots = useMemo(() => {
    const now = Date.now();
    const deadlineMs = earliestDeadline
      ? new Date(earliestDeadline).getTime()
      : now + 3 * 60 * 60 * 1000;
    const span = Math.max(30 * 60 * 1000, deadlineMs - now);
    const step = span / 3;
    return [0, 1, 2].map((idx) => {
      const target = new Date(Math.min(deadlineMs - 5 * 60 * 1000, now + step * (idx + 0.5)));
      return {
        id: `slot-${idx}`,
        iso: target.toISOString(),
        label: idx === 0 ? `Around ${formatTime(target)}` : formatTime(target),
        tag: idx === 0 ? 'Recommended' : idx === 2 ? 'Before closing' : 'Available',
      };
    });
  }, [earliestDeadline]);

  const [selectedSlot, setSelectedSlot] = useState(pickupSlots[0]?.iso || '');
  const [restaurantSlots, setRestaurantSlots] = useState([]);
  const [selectedSlotId, setSelectedSlotId] = useState('');

  useEffect(() => {
    const restId = items[0]?.restaurantId;
    if (!restId) return;
    marketplacePlusService
      .getRestaurantPickupSlots(restId)
      .then((res) => {
        const list = (res.data?.slots || []).filter((s) => s.bookedCount < s.maxCapacity);
        setRestaurantSlots(list);
        if (list.length > 0) {
          setSelectedSlotId(list[0]._id);
        }
      })
      .catch(() => {});
  }, [items]);

  const handleConfirmOrder = async (e) => {
    e.preventDefault();
    if (!items.length) return;
    if (!customerName.trim() || customerName.trim().length < 2) {
      setError('Please enter a valid full name for pickup coordination.');
      return;
    }
    const cleanPhone = customerPhone.replace(/[\s\-()]/g, '');
    if (!/^\+?\d{7,15}$/.test(cleanPhone)) {
      setError('Please enter a valid phone number (7 to 15 digits).');
      return;
    }
    setError('');
    setSubmitting(true);

    try {
      const idempotencyKey = `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const orderRes = await orderService.create({
        items: items.map((i) => ({
          foodListingId: i.foodListingId,
          quantity: i.quantity,
        })),
        paymentMethod,
        pickupTime: selectedSlot || undefined,
        ...(selectedSlotId ? { pickupSlotId: selectedSlotId } : {}),
        idempotencyKey,
      });

      const createdOrder = orderRes.data?.order;
      clearCart();
      showToast('Order placed! Pay directly at pickup when collecting your meal.', 'success');
      navigate(`/customer/orders/confirmation/${createdOrder._id}`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to place order.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (!items.length) {
    return (
      <div className="bg-background min-h-screen flex flex-col items-center justify-center p-gutter-lg gap-gutter-md">
        <p className="text-body-lg text-on-surface-variant">Your cart is empty.</p>
        <Link
          to="/explore"
          className="px-gutter-lg py-2.5 rounded bg-primary text-on-primary font-label text-label-md"
        >
          Browse Surplus Food
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-background text-on-background font-body min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-surface border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg h-16 flex items-center gap-gutter-sm">
          <Link
            to="/cart"
            aria-label="Back to Cart"
            className="w-10 h-10 rounded-full border border-outline-variant flex items-center justify-center text-on-surface hover:bg-surface-container"
          >
            <span className="material-symbols-outlined">arrow_back</span>
          </Link>
          <h1 className="font-headline text-title-lg text-on-surface">Checkout — Pay at Pickup</h1>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md lg:px-gutter-lg py-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
          <ErrorBanner message={error} />

          <form id="checkout-form" onSubmit={handleConfirmOrder} className="flex flex-col gap-gutter-lg">
            {/* Customer Details */}
            <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
              <h2 className="font-headline text-title-lg text-on-surface">Customer Details</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <Input
                  label="Full Name"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Enter pickup contact name"
                />
                <Input
                  type="tel"
                  label="Phone Number"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                />
              </div>
              <Alert variant="info">
                All prices and item availability are verified atomically on our servers when your order is placed.
              </Alert>
            </section>

            {/* Pickup Time Selection */}
            <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-lg text-on-surface">
                  Select Pickup Time Slot
                </h2>
                {earliestDeadline && (
                  <span className="text-body-sm text-on-warning-container font-medium">
                    Deadline: {formatDateTime(earliestDeadline)}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                {restaurantSlots.length > 0
                  ? restaurantSlots.map((slot) => {
                      const checked = selectedSlotId === slot._id;
                      const remaining = Math.max(0, slot.maxCapacity - slot.bookedCount);
                      return (
                        <label
                          key={slot._id}
                          className={`rounded-lg p-gutter-md cursor-pointer flex items-center gap-gutter-sm ${
                            checked
                              ? 'border-2 border-primary bg-primary-container'
                              : 'border border-outline-variant hover:border-primary'
                          }`}
                        >
                          <input
                            type="radio"
                            name="slot"
                            checked={checked}
                            onChange={() => {
                              setSelectedSlotId(slot._id);
                              setSelectedSlot(slot.startTime);
                            }}
                            className="text-primary focus:ring-primary"
                          />
                          <div>
                            <span className="font-label text-label-md text-on-surface block">
                              {slot.slotLabel}
                            </span>
                            <span className="text-body-sm text-primary">
                              {remaining} slot{remaining === 1 ? '' : 's'} left
                            </span>
                          </div>
                        </label>
                      );
                    })
                  : pickupSlots.map((slot) => {
                      const checked = selectedSlot === slot.iso;
                      return (
                        <label
                          key={slot.id}
                          className={`rounded-lg p-gutter-md cursor-pointer flex items-center gap-gutter-sm ${
                            checked
                              ? 'border-2 border-primary bg-primary-container'
                              : 'border border-outline-variant hover:border-primary'
                          }`}
                        >
                          <input
                            type="radio"
                            name="slot"
                            checked={checked}
                            onChange={() => setSelectedSlot(slot.iso)}
                            className="text-primary focus:ring-primary"
                          />
                          <div>
                            <span className="font-label text-label-md text-on-surface block">
                              {slot.label}
                            </span>
                            <span className="text-body-sm text-on-surface-variant">
                              {slot.tag}
                            </span>
                          </div>
                        </label>
                      );
                    })}
              </div>
            </section>

            {/* Pay at Pickup Options */}
            <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
              <div>
                <h2 className="font-headline text-title-lg text-on-surface">Pay at Pickup</h2>
                <p className="text-body-sm text-on-surface-variant mt-0.5">
                  No online prepayment required. Payment starts as <strong>Pending</strong> and is marked <strong>Paid</strong> once restaurant staff confirm counter collection.
                </p>
              </div>
              <div className="flex flex-col gap-gutter-sm">
                <label
                  className={`rounded-lg p-gutter-md cursor-pointer flex items-center justify-between ${
                    paymentMethod === 'cash_on_pickup'
                      ? 'border-2 border-primary bg-surface-container-low'
                      : 'border border-outline-variant hover:border-primary'
                  }`}
                >
                  <div className="flex items-center gap-gutter-sm">
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentMethod === 'cash_on_pickup'}
                      onChange={() => setPaymentMethod('cash_on_pickup')}
                      className="text-primary focus:ring-primary"
                    />
                    <div>
                      <span className="font-label text-label-lg text-on-surface block">
                        Cash on Pickup
                      </span>
                      <span className="text-body-sm text-on-surface-variant">
                        Pay cash directly at the restaurant counter during OTP pickup verification
                      </span>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-primary" aria-hidden="true">
                    payments
                  </span>
                </label>

                <label
                  className={`rounded-lg p-gutter-md cursor-pointer flex items-center justify-between ${
                    paymentMethod === 'upi_on_pickup'
                      ? 'border-2 border-primary bg-surface-container-low'
                      : 'border border-outline-variant hover:border-primary'
                  }`}
                >
                  <div className="flex items-center gap-gutter-sm">
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentMethod === 'upi_on_pickup'}
                      onChange={() => setPaymentMethod('upi_on_pickup')}
                      className="text-primary focus:ring-primary"
                    />
                    <div>
                      <span className="font-label text-label-lg text-on-surface block">
                        UPI at Pickup Counter
                      </span>
                      <span className="text-body-sm text-on-surface-variant">
                        Scan the restaurant counter UPI QR code when collecting your food
                      </span>
                    </div>
                  </div>
                  <span className="material-symbols-outlined text-primary" aria-hidden="true">
                    qr_code_scanner
                  </span>
                </label>
              </div>
            </section>
          </form>
        </div>

        {/* Order Summary */}
        <aside className="lg:col-span-4 bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
          <h2 className="font-headline text-title-lg text-on-surface">Order Summary</h2>
          <div className="text-body-sm text-on-surface-variant pb-gutter-sm border-b border-outline-variant">
            <strong className="text-on-surface block">{restaurantName || 'Restaurant'}</strong>
            <span>{restaurantAddress}</span>
          </div>

          <div className="flex flex-col gap-gutter-xs text-body-md border-b border-outline-variant pb-gutter-md tabular-nums">
            {items.map((item) => (
              <div key={item.foodListingId} className="flex justify-between">
                <span>
                  {item.quantity} × {item.foodName}
                </span>
                <span>{formatCurrency(item.unitPrice * item.quantity)}</span>
              </div>
            ))}
          </div>

          {savings > 0 && (
            <div className="flex flex-col gap-1 text-body-sm border-b border-outline-variant pb-gutter-sm tabular-nums">
              <div className="flex justify-between text-on-surface-variant">
                <span>Original Value</span>
                <span>{formatCurrency(originalTotal)}</span>
              </div>
              <div className="flex justify-between text-primary font-medium">
                <span>Surplus Savings</span>
                <span>−{formatCurrency(savings)}</span>
              </div>
              <div className="flex justify-between text-on-surface-variant">
                <span>Platform Pickup Fee</span>
                <span>₹0</span>
              </div>
            </div>
          )}

          <div className="flex justify-between items-baseline tabular-nums">
            <span className="font-headline text-title-md text-on-surface">Pay at Counter</span>
            <span className="font-display text-headline-md text-primary">
              {formatCurrency(subtotal)}
            </span>
          </div>

          <Button
            type="submit"
            form="checkout-form"
            variant="forest"
            size="lg"
            loading={submitting}
            className="w-full"
          >
            {`Confirm Pay at Pickup • ${formatCurrency(subtotal)}`}
          </Button>
        </aside>
      </main>
    </div>
  );
};

export default CheckoutPage;
