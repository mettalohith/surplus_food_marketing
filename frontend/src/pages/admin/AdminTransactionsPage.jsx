import { useCallback, useEffect, useState } from 'react';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import adminService from '../../services/adminService';
import { extractErrorMessage } from '../../services/api';
import { formatCurrency, formatDateTime } from '../../utils/formatters';

export const AdminTransactionsPage = () => {
  const [tab, setTab] = useState('orders');
  const [orders, setOrders] = useState([]);
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ordRes, donRes] = await Promise.all([
        adminService.getOrders({ limit: 50 }),
        adminService.getDonations({ limit: 50 }),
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

  return (
    <PortalLayout portalType="admin" title="Orders & Donations">
      <div className="flex flex-wrap gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
        <button
          type="button"
          onClick={() => setTab('orders')}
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
          onClick={() => setTab('donations')}
          className={`px-gutter-md py-1.5 rounded-full font-label text-label-md ${
            tab === 'donations'
              ? 'bg-primary text-on-primary'
              : 'bg-surface border border-outline-variant text-on-surface-variant'
          }`}
        >
          NGO Donations ({donations.length})
        </button>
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
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-body-sm">
              {orders.map((o) => (
                <tr key={o._id}>
                  <td className="px-gutter-md py-3 font-mono font-semibold">{o.orderId}</td>
                  <td className="px-gutter-md py-3">{o.customerId?.name || 'Customer'}</td>
                  <td className="px-gutter-md py-3">{o.restaurantId?.restaurantName}</td>
                  <td className="px-gutter-md py-3 font-semibold tabular-nums">
                    {formatCurrency(o.totalAmount)}
                  </td>
                  <td className="px-gutter-md py-3 capitalize">{o.paymentStatus}</td>
                  <td className="px-gutter-md py-3 capitalize">{o.orderStatus.replace(/_/g, ' ')}</td>
                  <td className="px-gutter-md py-3">{formatDateTime(o.createdAt)}</td>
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
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-body-sm">
              {donations.map((d) => (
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
                  <td className="px-gutter-md py-3 capitalize">{d.status.replace(/_/g, ' ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PortalLayout>
  );
};

export default AdminTransactionsPage;
