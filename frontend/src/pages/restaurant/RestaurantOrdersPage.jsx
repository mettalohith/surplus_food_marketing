import { useCallback, useEffect, useState } from 'react';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import EmptyState from '../../components/EmptyState';
import ConfirmDialog from '../../components/ConfirmDialog';
import { StatusBadge } from '../../components/ui';
import orderService from '../../services/orderService';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../services/api';
import { formatCurrency, formatDateTime } from '../../utils/formatters';

export const RestaurantOrdersPage = () => {
  const { showToast } = useToast();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [otpOrder, setOtpOrder] = useState(null);
  const [otpInput, setOtpInput] = useState('');
  const [payOrder, setPayOrder] = useState(null);
  const [collectionMethod, setCollectionMethod] = useState('cash_on_pickup');
  const [collectionRef, setCollectionRef] = useState('');
  const [rejectOrder, setRejectOrder] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await orderService.getRestaurantOrders({ limit: 50 });
      setOrders(res.data?.orders || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to fetch incoming orders.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleAccept = async (id) => {
    setActionLoading(true);
    try {
      await orderService.accept(id);
      showToast('Order accepted!', 'success');
      loadOrders();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to accept order.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReady = async (id) => {
    setActionLoading(true);
    try {
      await orderService.markReady(id);
      showToast('Order marked ready for pickup.', 'success');
      loadOrders();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to mark order ready.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!rejectOrder) return;
    setActionLoading(true);
    try {
      await orderService.reject(rejectOrder._id, rejectReason || 'Unable to fulfill order');
      showToast('Order rejected and quantities restored.', 'info');
      setRejectOrder(null);
      setRejectReason('');
      loadOrders();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to reject order.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleVerifyPickup = async () => {
    if (!otpOrder || !otpInput.trim()) return;
    setActionLoading(true);
    try {
      await orderService.verifyPickup(otpOrder._id, otpInput.trim());
      showToast('Pickup verified! Order completed.', 'success');
      setOtpOrder(null);
      setOtpInput('');
      loadOrders();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Invalid pickup OTP.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmPayment = async () => {
    if (!payOrder) return;
    setActionLoading(true);
    try {
      await orderService.confirmPayment(payOrder._id, {
        collectionMethod,
        collectionReference: collectionRef.trim(),
      });
      showToast('Pay at Pickup payment confirmed as PAID.', 'success');
      setPayOrder(null);
      setCollectionRef('');
      loadOrders();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to confirm payment.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const activeCount = orders.filter((o) =>
    ['pending', 'confirmed', 'ready_for_pickup'].includes(o.orderStatus)
  ).length;

  return (
    <PortalLayout
      portalType="restaurant"
      title="Customer Orders"
      headerRight={
        <span className="px-gutter-md py-1 rounded-full bg-primary-container text-on-primary-container font-label text-label-md">
          {activeCount} Active Orders
        </span>
      }
    >
      <ErrorBanner message={error} onRetry={loadOrders} />

      {loading ? (
        <LoadingSpinner label="Loading customer orders..." />
      ) : orders.length === 0 ? (
        <EmptyState
          icon="receipt_long"
          title="No customer orders yet"
          description="Incoming orders for your discounted listings will appear here."
        />
      ) : (
        <div className="bg-surface border border-outline-variant rounded-lg overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container-low border-b border-outline-variant">
                <tr>
                  <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                    Order ID
                  </th>
                  <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                    Customer
                  </th>
                  <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                    Food Items
                  </th>
                  <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                    Amount
                  </th>
                  <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                    Order Time
                  </th>
                  <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                    Status
                  </th>
                  <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant text-body-sm">
                {orders.map((order) => (
                  <tr key={order._id}>
                    <td className="px-gutter-md py-3.5 font-mono text-mono-md font-semibold text-on-surface">
                      {order.orderId}
                    </td>
                    <td className="px-gutter-md py-3.5 text-on-surface">
                      <div>{order.customerId?.name || 'Customer'}</div>
                      <div className="text-body-sm text-on-surface-variant">
                        {order.customerId?.phone}
                      </div>
                    </td>
                    <td className="px-gutter-md py-3.5 text-on-surface">
                      {order.items.map((i) => `${i.quantity} × ${i.foodNameSnapshot}`).join(', ')}
                    </td>
                    <td className="px-gutter-md py-3.5 font-semibold tabular-nums">
                      <div>{formatCurrency(order.totalAmount)}</div>
                      <StatusBadge
                        status={order.paymentStatus}
                        label={`Pay at Pickup: ${order.paymentStatus}`}
                      />
                    </td>
                    <td className="px-gutter-md py-3.5 text-on-surface-variant">
                      {formatDateTime(order.createdAt)}
                    </td>
                    <td className="px-gutter-md py-3.5">
                      <StatusBadge status={order.orderStatus} />
                    </td>
                    <td className="px-gutter-md py-3.5">
                      <div className="flex flex-wrap gap-gutter-xs">
                        {order.orderStatus === 'pending' && (
                          <>
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handleAccept(order._id)}
                              className="px-2.5 py-1 rounded bg-primary text-on-primary font-label text-label-sm"
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => setRejectOrder(order)}
                              className="px-2.5 py-1 rounded border border-error text-error font-label text-label-sm"
                            >
                              Reject
                            </button>
                          </>
                        )}

                        {order.orderStatus === 'confirmed' && (
                          <>
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handleReady(order._id)}
                              className="px-2.5 py-1 rounded border border-primary text-primary font-label text-label-sm hover:bg-primary-container"
                            >
                              Mark as Ready
                            </button>
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => setOtpOrder(order)}
                              className="px-2.5 py-1 rounded bg-primary text-on-primary font-label text-label-sm"
                            >
                              Verify Pickup
                            </button>
                          </>
                        )}

                        {order.orderStatus === 'ready_for_pickup' && (
                          <button
                            type="button"
                            disabled={actionLoading}
                            onClick={() => setOtpOrder(order)}
                            className="px-2.5 py-1 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-on-primary-container"
                          >
                            Verify Pickup
                          </button>
                        )}

                        {order.paymentStatus === 'pending' &&
                          ['confirmed', 'ready_for_pickup', 'completed'].includes(
                            order.orderStatus
                          ) && (
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => setPayOrder(order)}
                              className="px-2.5 py-1 rounded border border-primary-forest text-primary-forest font-label text-label-sm hover:bg-primary-container/50"
                            >
                              Confirm Payment
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Verify Pickup OTP Modal */}
      <ConfirmDialog
        open={Boolean(otpOrder)}
        title={`Verify Pickup for ${otpOrder?.orderId}`}
        message="Ask the customer for their 6-digit Pickup OTP shown on their confirmation pass."
        confirmLabel="Complete Pickup"
        loading={actionLoading}
        onCancel={() => {
          setOtpOrder(null);
          setOtpInput('');
        }}
        onConfirm={handleVerifyPickup}
      >
        <input
          type="text"
          value={otpInput}
          onChange={(e) => setOtpInput(e.target.value)}
          placeholder="Enter 6-digit Pickup OTP"
          className="rounded border border-outline-variant px-gutter-md py-2 font-mono text-title-md tracking-widest"
        />
      </ConfirmDialog>

      {/* Reject Order Modal */}
      <ConfirmDialog
        open={Boolean(rejectOrder)}
        title={`Reject Order ${rejectOrder?.orderId}?`}
        message="Rejecting this order restores the reserved quantity back to the listing."
        confirmLabel="Reject Order"
        destructive
        loading={actionLoading}
        onCancel={() => {
          setRejectOrder(null);
          setRejectReason('');
        }}
        onConfirm={handleReject}
      >
        <input
          type="text"
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder="Optional rejection reason"
          className="rounded border border-outline-variant px-gutter-md py-2 text-body-sm"
        />
      </ConfirmDialog>
      {/* Confirm Pay at Pickup Modal */}
      <ConfirmDialog
        open={Boolean(payOrder)}
        title={`Confirm Payment Collected for ${payOrder?.orderId}`}
        message={`Record counter collection of ${formatCurrency(payOrder?.totalAmount || 0)} and update payment status from PENDING to PAID.`}
        confirmLabel="Confirm Payment"
        loading={actionLoading}
        onCancel={() => {
          setPayOrder(null);
          setCollectionRef('');
        }}
        onConfirm={handleConfirmPayment}
      >
        <div className="flex flex-col gap-2">
          <select
            value={collectionMethod}
            onChange={(e) => setCollectionMethod(e.target.value)}
            className="rounded border border-outline-variant px-gutter-md py-2 text-body-sm"
          >
            <option value="cash_on_pickup">Cash Collected at Counter</option>
            <option value="upi_on_pickup">UPI Collected at Counter</option>
            <option value="pay_at_pickup">Other Counter Collection</option>
          </select>
          <input
            type="text"
            value={collectionRef}
            onChange={(e) => setCollectionRef(e.target.value)}
            placeholder="Optional counter receipt / UPI ref..."
            className="rounded border border-outline-variant px-gutter-md py-2 text-body-sm"
          />
        </div>
      </ConfirmDialog>
    </PortalLayout>
  );
};

export default RestaurantOrdersPage;
