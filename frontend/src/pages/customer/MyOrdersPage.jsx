import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import CustomerLayout from '../../layouts/CustomerLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import EmptyState from '../../components/EmptyState';
import ConfirmDialog from '../../components/ConfirmDialog';
import ImageUploader from '../../components/ImageUploader';
import { Modal, StatusBadge } from '../../components/ui';
import ActivityTimeline from '../../components/ActivityTimeline';
import orderService from '../../services/orderService';
import reviewService from '../../services/reviewService';
import complaintService from '../../services/complaintService';
import marketplacePlusService from '../../services/marketplacePlusService';
import activityService from '../../services/activityService';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../services/api';
import { formatCurrency, formatDateTime } from '../../utils/formatters';

const STATUS_BADGE = {
  pending: 'bg-warning-container text-on-warning-container',
  confirmed: 'bg-info-container text-on-info-container',
  ready_for_pickup: 'bg-info-container text-on-info-container',
  completed: 'bg-success-container text-on-success-container',
  cancelled: 'bg-error-container text-on-error-container',
  rejected: 'bg-error-container text-on-error-container',
};

export const MyOrdersPage = () => {
  const { showToast } = useToast();
  const [orders, setOrders] = useState([]);
  const [waitlistEntries, setWaitlistEntries] = useState([]);
  const [tab, setTab] = useState('active');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Cancel modal
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Timeline modal
  const [timelineOrder, setTimelineOrder] = useState(null);
  const [timelineItems, setTimelineItems] = useState([]);
  const [timelineLoading, setTimelineLoading] = useState(false);

  const openOrderTimeline = async (order) => {
    setTimelineOrder(order);
    setTimelineLoading(true);
    try {
      const res = await activityService.getTimeline({ entityType: 'order', entityId: order._id });
      setTimelineItems(res.data?.activities || []);
    } catch {
      setTimelineItems([]);
    } finally {
      setTimelineLoading(false);
    }
  };

  // Review modal
  const [reviewOrder, setReviewOrder] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  // Complaint modal
  const [complaintOrder, setComplaintOrder] = useState(null);
  const [complaintCategory, setComplaintCategory] = useState('food_quality');
  const [complaintDescription, setComplaintDescription] = useState('');
  const [evidenceFiles, setEvidenceFiles] = useState([]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [res, waitRes] = await Promise.all([
        orderService.getMyOrders({ limit: 50 }),
        marketplacePlusService.getMyWaitlist().catch(() => ({ data: { entries: [] } })),
      ]);
      setOrders(res.data?.orders || []);
      setWaitlistEntries(waitRes.data?.entries || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load your orders.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const grouped = useMemo(() => {
    return {
      active: orders.filter((o) => ['pending', 'confirmed', 'ready_for_pickup'].includes(o.orderStatus)),
      completed: orders.filter((o) => o.orderStatus === 'completed'),
      cancelled: orders.filter((o) => ['cancelled', 'rejected', 'expired'].includes(o.orderStatus)),
    };
  }, [orders]);

  const displayed = grouped[tab] || [];

  const handleCancelOrder = async () => {
    if (!cancelTarget) return;
    setActionLoading(true);
    try {
      await orderService.cancel(cancelTarget._id, cancelReason || 'Cancelled by customer');
      showToast('Order cancelled and reserved quantities released.', 'success');
      setCancelTarget(null);
      setCancelReason('');
      loadOrders();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to cancel order.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!reviewOrder) return;
    setActionLoading(true);
    try {
      await reviewService.create({
        orderId: reviewOrder._id,
        rating: Number(rating),
        comment,
      });
      showToast('Thank you for your review!', 'success');
      setReviewOrder(null);
      setComment('');
      setRating(5);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Unable to submit review.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleSubmitComplaint = async (e) => {
    e.preventDefault();
    if (!complaintOrder) return;
    setActionLoading(true);
    try {
      const fd = new FormData();
      fd.append('relatedOrderId', complaintOrder._id);
      fd.append('category', complaintCategory);
      fd.append('description', complaintDescription);
      for (const file of evidenceFiles) {
        fd.append('evidenceImages', file);
      }
      await complaintService.create(fd);
      showToast('Complaint submitted for admin review.', 'success');
      setComplaintOrder(null);
      setComplaintDescription('');
      setEvidenceFiles([]);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to submit complaint.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <CustomerLayout>
      <div className="max-w-5xl w-full mx-auto px-gutter-md lg:px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
          My Orders
        </h1>

        <div role="tablist" aria-label="Order status" className="flex flex-wrap gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
          {[
            { id: 'active', label: `Active Orders (${grouped.active.length})` },
            { id: 'completed', label: `Completed Orders (${grouped.completed.length})` },
            { id: 'cancelled', label: `Cancelled / Rejected (${grouped.cancelled.length})` },
          ].map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`px-gutter-md py-2 rounded-full font-label text-label-lg ${
                tab === t.id
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface border border-outline-variant text-on-surface-variant'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <ErrorBanner message={error} onRetry={loadOrders} />

        {waitlistEntries.filter((w) => ['waiting', 'offered'].includes(w.status)).length > 0 && (
          <section className="bg-surface border border-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-title-md text-on-surface">
              My Food Reservation Waitlist
            </h2>
            <div className="divide-y divide-outline-variant">
              {waitlistEntries
                .filter((w) => ['waiting', 'offered'].includes(w.status))
                .map((w) => (
                  <div
                    key={w._id}
                    className="py-2 flex flex-wrap items-center justify-between gap-2 text-body-sm"
                  >
                    <div>
                      <strong className="text-on-surface">
                        {w.foodListingId?.foodName || 'Food Listing'}
                      </strong>{' '}
                      • Qty: {w.requestedQuantity} •{' '}
                      <span className="capitalize font-medium text-primary">{w.status}</span>
                    </div>
                    <div className="flex gap-2">
                      {w.status === 'offered' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await marketplacePlusService.claimWaitlistOffer(w._id);
                              showToast('Waitlist offer claimed! Order created.', 'success');
                              loadOrders();
                            } catch (err) {
                              showToast(extractErrorMessage(err, 'Could not claim offer.'), 'error');
                            }
                          }}
                          className="px-3 py-1 rounded bg-primary text-on-primary font-label text-label-sm"
                        >
                          Claim Now
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await marketplacePlusService.leaveWaitlist(w._id);
                          loadOrders();
                        }}
                        className="px-3 py-1 rounded border border-outline-variant font-label text-label-sm"
                      >
                        Leave
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </section>
        )}

        {loading ? (
          <LoadingSpinner label="Loading your orders..." />
        ) : displayed.length === 0 ? (
          <EmptyState
            icon="receipt_long"
            title={`No ${tab} orders`}
            description="Orders placed from discounted listings will appear here."
            actionLabel="Explore Surplus Food"
            actionTo="/explore"
          />
        ) : (
          <section className="flex flex-col gap-gutter-md">
            {displayed.map((order) => (
              <article
                key={order._id}
                className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md shadow-sm"
              >
                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    <span className="font-mono text-mono-md text-on-surface font-semibold">
                      {order.orderId}
                    </span>
                    <StatusBadge status={order.orderStatus} />
                    <StatusBadge status={order.paymentStatus} label={`Payment: ${order.paymentStatus}`} />
                  </div>
                  <h2 className="font-headline text-title-lg text-on-surface">
                    {order.restaurantId?.restaurantName || 'Partner Restaurant'}
                  </h2>
                  <p className="text-body-md text-on-surface-variant">
                    {order.items.map((i) => `${i.quantity} × ${i.foodNameSnapshot}`).join(', ')}
                  </p>
                  <p className="text-body-sm text-on-surface-variant">
                    Ordered {formatDateTime(order.requestedAt || order.orderedAt || order.createdAt)}
                    {order.approvedAt && ` • Approved ${formatDateTime(order.approvedAt)}`}
                    {(order.pickedUpAt || order.completedAt) &&
                      ` • Collected & Completed ${formatDateTime(order.pickedUpAt || order.completedAt)}`}
                    {order.cancelledAt && ` • Cancelled ${formatDateTime(order.cancelledAt)}`}
                  </p>
                  {!['cancelled', 'rejected', 'expired'].includes(order.orderStatus) && (
                    <div
                      aria-label="Order progress"
                      className="flex flex-wrap items-center gap-1.5 pt-1 text-label-sm"
                    >
                      {[
                        { label: 'Placed', done: true },
                        { label: 'Accepted', done: ['confirmed', 'ready_for_pickup', 'completed'].includes(order.orderStatus) },
                        { label: 'Ready', done: ['ready_for_pickup', 'completed'].includes(order.orderStatus) },
                        { label: 'Completed', done: order.orderStatus === 'completed' },
                      ].map((step, idx, arr) => (
                        <span key={step.label} className="inline-flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full font-label ${
                              step.done
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-surface-container text-on-surface-variant'
                            }`}
                          >
                            {step.label}
                          </span>
                          {idx < arr.length - 1 && (
                            <span className="text-on-surface-variant" aria-hidden="true">
                              →
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-gutter-sm">
                  <span className="font-headline text-title-lg text-on-surface tabular-nums">
                    {formatCurrency(order.totalAmount)}
                  </span>
                  <div className="flex flex-wrap gap-gutter-xs justify-end">
                    <Link
                      to={`/customer/orders/confirmation/${order._id}`}
                      className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-on-primary-container"
                    >
                      Pickup Pass
                    </Link>

                    {['pending', 'confirmed'].includes(order.orderStatus) && (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(order)}
                        className="px-gutter-md py-2 rounded border border-error text-error font-label text-label-sm hover:bg-error-container"
                      >
                        Cancel
                      </button>
                    )}

                    {order.orderStatus === 'completed' && (
                      <button
                        type="button"
                        onClick={() => setReviewOrder(order)}
                        className="px-gutter-md py-2 rounded border border-primary text-primary font-label text-label-sm hover:bg-primary-container"
                      >
                        Rate &amp; Review
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openOrderTimeline(order)}
                      className="px-gutter-md py-2 rounded border border-outline-variant text-on-surface font-label text-label-sm hover:bg-surface-container"
                    >
                      Timeline
                    </button>

                    <button
                      type="button"
                      onClick={() => setComplaintOrder(order)}
                      className="px-gutter-md py-2 rounded border border-outline-variant text-on-surface-variant font-label text-label-sm hover:bg-surface-container"
                    >
                      Report Issue
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </section>
        )}
      </div>

      {/* Cancel Order Confirmation */}
      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title={`Cancel Order ${cancelTarget?.orderId}?`}
        message="Cancelling releases your reserved meals back to the marketplace."
        confirmLabel="Cancel Order"
        destructive
        loading={actionLoading}
        onCancel={() => setCancelTarget(null)}
        onConfirm={handleCancelOrder}
      >
        <input
          type="text"
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="Optional cancellation reason"
          className="rounded border border-outline-variant px-gutter-md py-2 text-body-sm"
        />
      </ConfirmDialog>

      {/* Review Modal */}
      {reviewOrder && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-gutter-md">
          <form
            onSubmit={handleSubmitReview}
            className="bg-surface border border-outline-variant rounded-xl max-w-md w-full p-gutter-lg shadow-lg flex flex-col gap-gutter-md"
          >
            <h3 className="font-headline text-title-lg text-on-surface">
              Review {reviewOrder.restaurantId?.restaurantName}
            </h3>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Rating (1 to 5)</span>
              <select
                value={rating}
                onChange={(e) => setRating(e.target.value)}
                className="rounded border border-outline-variant px-gutter-md py-2"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} ★
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Comment</span>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share your pickup and meal experience..."
                className="rounded border border-outline-variant px-gutter-md py-2"
              />
            </label>
            <div className="flex justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setReviewOrder(null)}
                className="px-gutter-md py-2 rounded border border-outline-variant font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-md"
              >
                Submit Review
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Complaint Modal */}
      {complaintOrder && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-gutter-md">
          <form
            onSubmit={handleSubmitComplaint}
            className="bg-surface border border-outline-variant rounded-xl max-w-md w-full p-gutter-lg shadow-lg flex flex-col gap-gutter-md"
          >
            <h3 className="font-headline text-title-lg text-on-surface">
              Report Issue ({complaintOrder.orderId})
            </h3>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Category</span>
              <select
                value={complaintCategory}
                onChange={(e) => setComplaintCategory(e.target.value)}
                className="rounded border border-outline-variant px-gutter-md py-2"
              >
                <option value="food_quality">Food Quality</option>
                <option value="hygiene">Hygiene / Packaging</option>
                <option value="incorrect_quantity">Incorrect Quantity</option>
                <option value="pickup_issue">Pickup Issue</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Description</span>
              <textarea
                rows={3}
                required
                value={complaintDescription}
                onChange={(e) => setComplaintDescription(e.target.value)}
                placeholder="Describe what went wrong..."
                className="rounded border border-outline-variant px-gutter-md py-2"
              />
            </label>
            <ImageUploader
              label="Evidence Images (Optional)"
              multiple
              onFileSelect={(files) => setEvidenceFiles(Array.isArray(files) ? files : [files])}
            />
            <div className="flex justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setComplaintOrder(null)}
                className="px-gutter-md py-2 rounded border border-outline-variant font-label text-label-md"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionLoading}
                className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-md"
              >
                Submit Complaint
              </button>
            </div>
          </form>
        </div>
      )}
      <Modal
        open={Boolean(timelineOrder)}
        onClose={() => setTimelineOrder(null)}
        title={`Order Timeline — ${timelineOrder?.orderId || ''}`}
        subtitle="Backend-recorded UTC events formatted in local Asia/Kolkata time"
      >
        <ActivityTimeline items={timelineItems} loading={timelineLoading} title="" />
      </Modal>
    </CustomerLayout>
  );
};

export default MyOrdersPage;
