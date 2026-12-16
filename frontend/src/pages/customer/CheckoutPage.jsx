import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import orderService from '../../services/orderService';
import paymentService from '../../services/paymentService';
import marketplacePlusService from '../../services/marketplacePlusService';
import { extractErrorMessage } from '../../services/api';
import { formatCurrency, formatDateTime, formatTime } from '../../utils/formatters';
import ErrorBanner from '../../components/ErrorBanner';

const computeSandboxSignature = async (orderId, paymentId) => {
  const encoder = new TextEncoder();
  const key = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode('sandbox_dev_secret'),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuffer = await window.crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(`${orderId}|${paymentId}`)
  );
  return Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

export const CheckoutPage = () => {
  const { user } = useAuth();
  const { items, subtotal, restaurantName, restaurantAddress, earliestDeadline, clearCart } =
    useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [customerName, setCustomerName] = useState(user?.name || '');
  const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
  const [paymentMethod, setPaymentMethod] = useState('online');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Generate 3 pickup slots prior to earliestDeadline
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

  // Sandbox / Razorpay pending step
  const [pendingPayment, setPendingPayment] = useState(null);

  const handleConfirmOrder = async (e) => {
    e.preventDefault();
    if (!items.length) return;
    setError('');
    setSubmitting(true);

    try {
      const idempotencyKey = `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const orderRes = await orderService.create({
        items: items.map((i) => ({
          foodListingId: i.foodListingId,
          quantity: i.quantity,
        })),
        pickupTime: selectedSlot || undefined,
        ...(selectedSlotId ? { pickupSlotId: selectedSlotId } : {}),
        idempotencyKey,
      });

      const createdOrder = orderRes.data?.order;

      if (paymentMethod === 'pay_at_pickup') {
        clearCart();
        showToast('Order placed! Pay at pickup counter.', 'success');
        navigate(`/customer/orders/confirmation/${createdOrder._id}`);
        return;
      }

      // Create payment order on backend (uses Razorpay when configured, or labelled sandbox_mock)
      const payRes = await paymentService.createOrder(createdOrder._id, 'razorpay');
      setPendingPayment({
        order: createdOrder,
        gatewayOrder: payRes.data?.gatewayOrder,
        mode: payRes.data?.mode,
      });
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to place order.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteSandboxPayment = async () => {
    if (!pendingPayment) return;
    setSubmitting(true);
    setError('');
    try {
      const rzOrderId = pendingPayment.gatewayOrder.id;
      const rzPaymentId = `pay_sandbox_${Date.now()}`;
      const signature = await computeSandboxSignature(rzOrderId, rzPaymentId);

      await paymentService.verify({
        orderId: pendingPayment.order._id,
        razorpayOrderId: rzOrderId,
        razorpayPaymentId: rzPaymentId,
        razorpaySignature: signature,
      });

      clearCart();
      showToast('Sandbox payment verified and order confirmed!', 'success');
      navigate(`/customer/orders/confirmation/${pendingPayment.order._id}`);
    } catch (err) {
      setError(extractErrorMessage(err, 'Payment verification failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (!items.length && !pendingPayment) {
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
          <h1 className="font-headline text-title-lg text-on-surface">Checkout</h1>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md lg:px-gutter-lg py-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
          <ErrorBanner message={error} />

          {pendingPayment ? (
            <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
              <span className="self-start px-3 py-1 rounded-full bg-info-container text-on-info-container font-label text-label-sm">
                {pendingPayment.mode === 'sandbox_mock'
                  ? 'Development Sandbox Payment Mode'
                  : 'Razorpay Payment Verification'}
              </span>
              <h2 className="font-headline text-headline-sm text-on-surface">
                Complete Payment for Order {pendingPayment.order.orderId}
              </h2>
              <p className="text-body-md text-on-surface-variant">
                Server-calculated amount:{' '}
                <strong className="text-on-surface">
                  {formatCurrency(pendingPayment.order.totalAmount)}
                </strong>
                . Gateway Order ID:{' '}
                <span className="font-mono text-body-sm">{pendingPayment.gatewayOrder?.id}</span>
              </p>

              {pendingPayment.mode === 'sandbox_mock' ? (
                <div className="flex flex-wrap gap-gutter-md">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleCompleteSandboxPayment}
                    className="bg-primary text-on-primary px-gutter-lg py-3 rounded font-label text-label-lg hover:bg-on-primary-container disabled:opacity-60"
                  >
                    {submitting ? 'Verifying...' : 'Authorize Development Sandbox Payment'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearCart();
                      navigate(`/customer/orders/confirmation/${pendingPayment.order._id}`);
                    }}
                    className="border border-outline-variant text-on-surface px-gutter-lg py-3 rounded font-label text-label-md hover:bg-surface-container"
                  >
                    Pay Later / Continue to Order Pass
                  </button>
                </div>
              ) : (
                <p className="text-body-sm text-on-surface-variant">
                  Razorpay live mode is configured with key{' '}
                  <span className="font-mono">{pendingPayment.gatewayOrder?.keyId}</span>. Complete
                  checkout using Razorpay Checkout SDK and verify signature via{' '}
                  <code>/api/payments/verify</code>.
                </p>
              )}
            </section>
          ) : (
            <form id="checkout-form" onSubmit={handleConfirmOrder} className="flex flex-col gap-gutter-lg">
              {/* Customer Details */}
              <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                <h2 className="font-headline text-title-lg text-on-surface">Customer Details</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-on-surface">Full Name</span>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md focus:border-primary focus:ring-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-md text-on-surface">Phone Number</span>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="rounded border border-outline-variant px-gutter-md py-2.5 text-body-md focus:border-primary focus:ring-primary"
                    />
                  </label>
                </div>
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

              {/* Payment Options */}
              <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
                <h2 className="font-headline text-title-lg text-on-surface">Payment Options</h2>
                <div className="flex flex-col gap-gutter-sm">
                  <label
                    className={`rounded-lg p-gutter-md cursor-pointer flex items-center justify-between ${
                      paymentMethod === 'online'
                        ? 'border-2 border-primary bg-surface-container-low'
                        : 'border border-outline-variant hover:border-primary'
                    }`}
                  >
                    <div className="flex items-center gap-gutter-sm">
                      <input
                        type="radio"
                        name="payment"
                        checked={paymentMethod === 'online'}
                        onChange={() => setPaymentMethod('online')}
                        className="text-primary focus:ring-primary"
                      />
                      <div>
                        <span className="font-label text-label-lg text-on-surface block">
                          Online Payment (Razorpay / Dev Sandbox)
                        </span>
                        <span className="text-body-sm text-on-surface-variant">
                          Verified signature flow with QR &amp; OTP pickup pass
                        </span>
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-primary" aria-hidden="true">
                      qr_code_2
                    </span>
                  </label>

                  <label
                    className={`rounded-lg p-gutter-md cursor-pointer flex items-center justify-between ${
                      paymentMethod === 'pay_at_pickup'
                        ? 'border-2 border-primary bg-surface-container-low'
                        : 'border border-outline-variant hover:border-primary'
                    }`}
                  >
                    <div className="flex items-center gap-gutter-sm">
                      <input
                        type="radio"
                        name="payment"
                        checked={paymentMethod === 'pay_at_pickup'}
                        onChange={() => setPaymentMethod('pay_at_pickup')}
                        className="text-primary focus:ring-primary"
                      />
                      <div>
                        <span className="font-label text-label-lg text-on-surface block">
                          Cash / UPI on Pickup
                        </span>
                        <span className="text-body-sm text-on-surface-variant">
                          Pay at the restaurant counter when presenting your pickup OTP
                        </span>
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-on-surface-variant" aria-hidden="true">
                      payments
                    </span>
                  </label>
                </div>
              </section>
            </form>
          )}
        </div>

        {/* Order Summary */}
        <aside className="lg:col-span-4 bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md shadow-sm">
          <h2 className="font-headline text-title-lg text-on-surface">Order Summary</h2>
          <div className="text-body-sm text-on-surface-variant pb-gutter-sm border-b border-outline-variant">
            <strong className="text-on-surface block">
              {restaurantName || pendingPayment?.order?.restaurantId?.restaurantName || 'Restaurant'}
            </strong>
            <span>{restaurantAddress}</span>
          </div>

          <div className="flex flex-col gap-gutter-xs text-body-md border-b border-outline-variant pb-gutter-md tabular-nums">
            {(pendingPayment?.order?.items || items).map((item) => (
              <div key={item.foodListingId} className="flex justify-between">
                <span>
                  {item.quantity} × {item.foodNameSnapshot || item.foodName}
                </span>
                <span>
                  {formatCurrency(
                    item.subtotal ?? item.unitPrice * item.quantity
                  )}
                </span>
              </div>
            ))}
          </div>

          <div className="flex justify-between items-baseline tabular-nums">
            <span className="font-headline text-title-md text-on-surface">Total Payable</span>
            <span className="font-display text-headline-md text-primary">
              {formatCurrency(pendingPayment?.order?.totalAmount ?? subtotal)}
            </span>
          </div>

          {!pendingPayment && (
            <button
              type="submit"
              form="checkout-form"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center bg-primary text-on-primary py-3 rounded font-label text-label-lg hover:bg-on-primary-container transition-colors disabled:opacity-60"
            >
              {submitting ? 'Placing Order...' : `Confirm Order • ${formatCurrency(subtotal)}`}
            </button>
          )}
        </aside>
      </main>
    </div>
  );
};

export default CheckoutPage;
