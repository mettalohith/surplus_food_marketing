import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import orderService from '../../services/orderService';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import { extractErrorMessage } from '../../services/api';
import { formatCurrency, formatDateTime } from '../../utils/formatters';

export const OrderConfirmationPage = () => {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [pickupPass, setPickupPass] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const loadOrder = async () => {
      try {
        const [orderRes, passRes] = await Promise.all([
          orderService.getById(id),
          orderService.getPickupPass(id).catch(() => null),
        ]);
        if (active) {
          setOrder(orderRes.data?.order || null);
          setPickupPass(passRes?.data?.pickupPass || null);
        }
      } catch (err) {
        if (active) setError(extractErrorMessage(err, 'Unable to load order confirmation.'));
      } finally {
        if (active) setLoading(false);
      }
    };
    loadOrder();
    return () => {
      active = false;
    };
  }, [id]);

  return (
    <div className="bg-background text-on-background font-body min-h-screen flex flex-col">
      <header className="bg-surface border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg h-16 flex items-center justify-between">
          <Link to="/customer/dashboard" className="flex items-center gap-gutter-sm">
            <span className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                eco
              </span>
            </span>
            <span className="font-headline text-title-lg text-on-surface">SurplusGuard</span>
          </Link>
          <Link to="/customer/orders" className="font-label text-label-lg text-primary hover:underline">
            All Orders
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-2xl w-full mx-auto px-gutter-md py-gutter-xl">
        {loading ? (
          <LoadingSpinner label="Loading order pass..." />
        ) : error || !order ? (
          <ErrorBanner message={error || 'Order not found.'} />
        ) : (
          <section className="bg-surface border border-outline-variant rounded-xl p-gutter-lg sm:p-gutter-xl shadow-sm flex flex-col items-center text-center gap-gutter-lg">
            <div className="w-16 h-16 rounded-full bg-success-container text-on-success-container flex items-center justify-center">
              <span className="material-symbols-outlined material-symbols-filled text-headline-lg">
                check_circle
              </span>
            </div>
            <div>
              <h1 className="font-headline text-headline-lg-mobile sm:text-headline-lg text-on-surface">
                {order.orderStatus === 'completed' ? 'Order Completed!' : 'Order Confirmed!'}
              </h1>
              <p className="text-body-md text-on-surface-variant mt-gutter-xs">
                Show this QR code or Pickup OTP at the restaurant counter before pickup closes.
              </p>
            </div>

            {/* Real Protected QR Code & Pickup OTP */}
            {pickupPass ? (
              <div className="w-full bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col sm:flex-row items-center justify-around gap-gutter-lg">
                <div className="p-2 bg-surface border border-outline-variant rounded-md flex items-center justify-center">
                  <QRCodeSVG
                    value={
                      pickupPass.qrPayload ||
                      JSON.stringify({
                        type: 'order',
                        orderId: order.orderId,
                        pickupCode: pickupPass.pickupCode,
                      })
                    }
                    size={120}
                  />
                </div>
                <div className="flex flex-col gap-gutter-xs text-center sm:text-left">
                  <span className="font-label text-label-md text-on-surface-variant">
                    PROTECTED PICKUP OTP
                  </span>
                  <span className="font-mono text-headline-lg text-primary tracking-widest tabular-nums">
                    {pickupPass.pickupCode}
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-full font-label text-label-sm self-center sm:self-start capitalize ${
                      order.paymentStatus === 'paid'
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-warning-container text-on-warning-container'
                    }`}
                  >
                    Pay at Pickup: {order.paymentStatus} • {formatCurrency(order.totalAmount)}
                  </span>
                  <span className="text-label-sm text-on-surface-variant">
                    Single-use credential • Keep private until counter handover
                  </span>
                </div>
              </div>
            ) : (
              <div className="w-full bg-surface-container-low border border-outline-variant rounded-lg p-gutter-md text-body-sm text-on-surface-variant">
                Pickup credential is no longer active for this order status ({order.orderStatus}).
              </div>
            )}

            {/* Order Details */}
            <div className="w-full text-left border border-outline-variant rounded-lg divide-y divide-outline-variant">
              <div className="p-gutter-md flex justify-between text-body-md">
                <span className="text-on-surface-variant">Order ID</span>
                <span className="font-mono text-mono-md text-on-surface font-semibold">
                  {order.orderId}
                </span>
              </div>
              <div className="p-gutter-md flex justify-between text-body-md">
                <span className="text-on-surface-variant">Status</span>
                <span className="font-semibold text-primary capitalize">
                  {order.orderStatus.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="p-gutter-md flex justify-between text-body-md">
                <span className="text-on-surface-variant">Restaurant</span>
                <span className="font-semibold text-on-surface text-right">
                  {order.restaurantId?.restaurantName}
                </span>
              </div>
              <div className="p-gutter-md flex justify-between text-body-md">
                <span className="text-on-surface-variant">Address</span>
                <span className="text-on-surface text-right">
                  {order.restaurantId?.address}
                </span>
              </div>
              <div className="p-gutter-md flex justify-between text-body-md">
                <span className="text-on-surface-variant">Food Items</span>
                <span className="text-on-surface text-right">
                  {order.items.map((i) => `${i.quantity} × ${i.foodNameSnapshot}`).join(', ')}
                </span>
              </div>
              {order.pickupTime && (
                <div className="p-gutter-md flex justify-between text-body-md">
                  <span className="text-on-surface-variant">Scheduled Pickup</span>
                  <span className="font-semibold text-on-warning-container">
                    {formatDateTime(order.pickupTime)}
                  </span>
                </div>
              )}
            </div>

            <div className="w-full flex flex-col sm:flex-row gap-gutter-md">
              <Link
                to="/customer/orders"
                className="flex-1 bg-primary text-on-primary py-3 rounded font-label text-label-lg hover:bg-on-primary-container transition-colors"
              >
                View My Orders
              </Link>
              <Link
                to="/customer/dashboard"
                className="flex-1 border border-outline-variant text-on-surface py-3 rounded font-label text-label-lg hover:bg-surface-container transition-colors"
              >
                Back to Home
              </Link>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};

export default OrderConfirmationPage;
