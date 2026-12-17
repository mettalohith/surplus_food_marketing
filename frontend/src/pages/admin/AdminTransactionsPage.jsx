import { useCallback, useEffect, useMemo, useState } from 'react';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import { Modal, StatusBadge, Button } from '../../components/ui';
import adminService from '../../services/adminService';
import { extractErrorMessage } from '../../services/api';
import { formatCurrency, formatDateTime } from '../../utils/formatters';

export const AdminTransactionsPage = ({ initialTab = 'orders' }) => {
  const [tab, setTab] = useState(initialTab);
  const [statusFilter, setStatusFilter] = useState('all');
  const [orders, setOrders] = useState([]);
  const [donations, setDonations] = useState([]);
  const [detailItem, setDetailItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setTab(initialTab);
    setStatusFilter('all');
  }, [initialTab]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ordRes, donRes] = await Promise.all([
        adminService.getOrders({ limit: 80 }),
        adminService.getDonations({ limit: 80 }),
      ]);
      setOrders(ordRes.data?.orders || []);
      setDonations(donRes.data?.donations || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load orders and donations.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'all') return orders;
    return orders.filter((o) => o.orderStatus === statusFilter);
  }, [orders, statusFilter]);

  const filteredDonations = useMemo(() => {
    if (statusFilter === 'all') return donations;
    return donations.filter((d) => d.status === statusFilter);
  }, [donations, statusFilter]);

  const statusPills =
    tab === 'orders'
      ? ['all', 'pending', 'confirmed', 'ready_for_pickup', 'completed', 'cancelled']
      : ['all', 'pending', 'accepted', 'ready_for_pickup', 'handed_over', 'completed', 'rejected', 'cancelled'];

  return (
    <PortalLayout
      portalType="admin"
      title={tab === 'orders' ? 'Customer Order Management' : 'Donation Management'}
    >
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
        <div className="flex flex-wrap gap-gutter-sm">
          <button
            type="button"
            onClick={() => {
              setTab('orders');
              setStatusFilter('all');
            }}
            className={`px-gutter-md py-1.5 rounded-full font-label text-label-md ${
              tab === 'orders'
                ? 'bg-primary text-on-primary'
                : 'bg-surface border border-outline-variant text-on-surface-variant'
            }`}
          >
            Customer Orders ({orders.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('donations');
              setStatusFilter('all');
            }}
            className={`px-gutter-md py-1.5 rounded-full font-label text-label-md ${
              tab === 'donations'
                ? 'bg-primary text-on-primary'
                : 'bg-surface border border-outline-variant text-on-surface-variant'
            }`}
          >
            NGO Donations ({donations.length})
          </button>
        </div>

        <div className="flex flex-wrap gap-gutter-xs">
          {statusPills.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1 rounded-full font-label text-label-sm capitalize ${
                statusFilter === st
                  ? 'bg-primary-forest text-warm-ivory'
                  : 'bg-surface border border-outline-variant text-on-surface-variant'
              }`}
            >
              {st.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      <ErrorBanner message={error} onRetry={loadData} />

      {loading ? (
        <LoadingSpinner label="Loading platform transactions..." />
      ) : tab === 'orders' ? (
        <div className="bg-surface border border-outline-variant rounded-lg overflow-hidden shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Order ID</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Customer</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Restaurant</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Amount</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Payment</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Status</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-body-sm">
              {filteredOrders.map((o) => (
                <tr key={o._id}>
                  <td className="px-gutter-md py-3 font-mono font-semibold">{o.orderId}</td>
                  <td className="px-gutter-md py-3">{o.customerId?.name || 'Customer'}</td>
                  <td className="px-gutter-md py-3">{o.restaurantId?.restaurantName}</td>
                  <td className="px-gutter-md py-3 font-semibold tabular-nums">
                    {formatCurrency(o.totalAmount)}
                  </td>
                  <td className="px-gutter-md py-3">
                    <StatusBadge status={o.paymentStatus} />
                  </td>
                  <td className="px-gutter-md py-3">
                    <StatusBadge status={o.orderStatus} />
                  </td>
                  <td className="px-gutter-md py-3">
                    <button
                      type="button"
                      onClick={() => setDetailItem({ kind: 'order', record: o })}
                      className="px-2.5 py-1 rounded border border-outline-variant font-label text-label-sm hover:bg-surface-container"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-surface border border-outline-variant rounded-lg overflow-hidden shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Donation ID</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">NGO</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Restaurant</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Food &amp; Qty</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Beneficiaries</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Status</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-body-sm">
              {filteredDonations.map((d) => (
                <tr key={d._id}>
                  <td className="px-gutter-md py-3 font-mono font-semibold">{d.donationId}</td>
                  <td className="px-gutter-md py-3">
                    {d.ngoId?.ngoDetails?.organizationName || d.ngoId?.name}
                  </td>
                  <td className="px-gutter-md py-3">{d.restaurantId?.restaurantName}</td>
                  <td className="px-gutter-md py-3">
                    {d.foodListingId?.foodName} ({d.requestedQuantity}{' '}
                    {d.foodListingId?.quantityUnit || 'units'})
                  </td>
                  <td className="px-gutter-md py-3 tabular-nums">{d.numberOfBeneficiaries}</td>
                  <td className="px-gutter-md py-3">
                    <StatusBadge status={d.status} />
                  </td>
                  <td className="px-gutter-md py-3">
                    <button
                      type="button"
                      onClick={() => setDetailItem({ kind: 'donation', record: d })}
                      className="px-2.5 py-1 rounded border border-outline-variant font-label text-label-sm hover:bg-surface-container"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={
          detailItem?.kind === 'order'
            ? `Order ${detailItem.record?.orderId}`
            : `Donation ${detailItem?.record?.donationId || ''}`
        }
        subtitle={`Created ${detailItem?.record?.createdAt ? formatDateTime(detailItem.record.createdAt) : ''}`}
      >
        {detailItem?.kind === 'order' ? (
          <div className="flex flex-col gap-gutter-sm text-body-sm">
            <p>
              <strong>Customer:</strong> {detailItem.record.customerId?.name} ({detailItem.record.customerId?.email})
            </p>
            <p>
              <strong>Restaurant:</strong> {detailItem.record.restaurantId?.restaurantName}
            </p>
            <p>
              <strong>Items:</strong>{' '}
              {(detailItem.record.items || []).map((i) => `${i.foodNameSnapshot} x${i.quantity}`).join(', ')}
            </p>
            <p>
              <strong>Total:</strong> {formatCurrency(detailItem.record.totalAmount)} • Payment:{' '}
              {detailItem.record.paymentStatus}
            </p>
            <p className="text-label-sm text-on-surface-variant">
              Requested: {formatDateTime(detailItem.record.requestedAt || detailItem.record.createdAt)}
              {detailItem.record.approvedAt && ` • Approved: ${formatDateTime(detailItem.record.approvedAt)}`}
              {detailItem.record.pickedUpAt && ` • Picked Up: ${formatDateTime(detailItem.record.pickedUpAt)}`}
              {detailItem.record.completedAt && ` • Completed: ${formatDateTime(detailItem.record.completedAt)}`}
            </p>
            {detailItem.record.cancellationReason && (
              <p className="text-error">
                <strong>Cancellation Reason:</strong> {detailItem.record.cancellationReason}
              </p>
            )}
          </div>
        ) : detailItem?.kind === 'donation' ? (
          <div className="flex flex-col gap-gutter-sm text-body-sm">
            <p>
              <strong>Requesting NGO:</strong>{' '}
              {detailItem.record.ngoId?.ngoDetails?.organizationName || detailItem.record.ngoId?.name}
            </p>
            <p>
              <strong>Donating Restaurant:</strong> {detailItem.record.restaurantId?.restaurantName} (
              {detailItem.record.restaurantId?.address})
            </p>
            <p>
              <strong>Food Item:</strong> {detailItem.record.foodListingId?.foodName} —{' '}
              {detailItem.record.requestedQuantity} {detailItem.record.foodListingId?.quantityUnit} (
              {detailItem.record.numberOfBeneficiaries} beneficiaries)
            </p>
            <p>
              <strong>Contact:</strong> {detailItem.record.contactPerson} ({detailItem.record.contactPhone})
            </p>
            <p className="text-label-sm text-on-surface-variant">
              Requested: {formatDateTime(detailItem.record.requestedAt || detailItem.record.createdAt)}
              {detailItem.record.approvedAt && ` • Approved: ${formatDateTime(detailItem.record.approvedAt)}`}
              {detailItem.record.handedOverAt && ` • Handed Over: ${formatDateTime(detailItem.record.handedOverAt)}`}
              {detailItem.record.completedAt && ` • Completed: ${formatDateTime(detailItem.record.completedAt)}`}
            </p>
            {(detailItem.record.rejectionReason || detailItem.record.cancellationReason) && (
              <p className="text-error">
                <strong>Reason:</strong>{' '}
                {detailItem.record.rejectionReason || detailItem.record.cancellationReason}
              </p>
            )}
          </div>
        ) : null}
        <div className="flex justify-end pt-3">
          <Button variant="secondary" onClick={() => setDetailItem(null)}>
            Close
          </Button>
        </div>
      </Modal>
    </PortalLayout>
  );
};

export default AdminTransactionsPage;
