import { useCallback, useEffect, useState } from 'react';
import PortalLayout from '../../layouts/PortalLayout';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import adminService from '../../services/adminService';
import { StatusBadge } from '../../components/ui';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../services/api';

export const AdminUsersPage = () => {
  const { showToast } = useToast();
  const [tab, setTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [restaurants, setRestaurants] = useState([]);
  const [ngos, setNgos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [uRes, rRes, nRes] = await Promise.all([
        adminService.getUsers({ limit: 50 }),
        adminService.getRestaurants({ limit: 50 }),
        adminService.getNgos({ limit: 50 }),
      ]);
      setUsers(uRes.data?.users || []);
      setRestaurants(rRes.data?.restaurants || []);
      setNgos(nRes.data?.ngos || []);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load account directories.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const handleToggleSuspend = async (userObj) => {
    const nextStatus = userObj.accountStatus === 'suspended' ? 'active' : 'suspended';
    try {
      await adminService.updateUserStatus(userObj._id, nextStatus);
      showToast(`Account ${nextStatus === 'suspended' ? 'suspended' : 'reactivated'}.`, 'success');
      loadDirectory();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update account status.'), 'error');
    }
  };

  return (
    <PortalLayout portalType="admin" title="Users, Restaurants & NGOs">
      <div className="flex flex-wrap gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
        {[
          { id: 'users', label: `All Users (${users.length})` },
          { id: 'restaurants', label: `Restaurants (${restaurants.length})` },
          { id: 'ngos', label: `NGOs (${ngos.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-gutter-md py-1.5 rounded-full font-label text-label-md ${
              tab === t.id
                ? 'bg-primary text-on-primary'
                : 'bg-surface border border-outline-variant text-on-surface-variant'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <ErrorBanner message={error} onRetry={loadDirectory} />

      {loading ? (
        <LoadingSpinner label="Loading accounts..." />
      ) : tab === 'users' ? (
        <div className="bg-surface border border-outline-variant rounded-lg overflow-hidden shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Name</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Email</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Role</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Verification</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Status</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-body-sm">
              {users.map((u) => (
                <tr key={u._id}>
                  <td className="px-gutter-md py-3 font-medium text-on-surface">{u.name}</td>
                  <td className="px-gutter-md py-3 text-on-surface-variant">{u.email}</td>
                  <td className="px-gutter-md py-3 capitalize">{u.role}</td>
                  <td className="px-gutter-md py-3 capitalize">
                    {String(u.verificationStatus || '').replace(/_/g, ' ')}
                  </td>
                  <td className="px-gutter-md py-3">
                    <span
                      className={`px-2 py-0.5 rounded-full font-label text-label-sm capitalize ${
                        u.accountStatus === 'active'
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-error-container text-on-error-container'
                      }`}
                    >
                      {u.accountStatus}
                    </span>
                  </td>
                  <td className="px-gutter-md py-3">
                    {u.role !== 'admin' && (
                      <button
                        type="button"
                        onClick={() => handleToggleSuspend(u)}
                        className={`px-2.5 py-1 rounded border font-label text-label-sm ${
                          u.accountStatus === 'suspended'
                            ? 'border-primary text-primary'
                            : 'border-error text-error'
                        }`}
                      >
                        {u.accountStatus === 'suspended' ? 'Activate' : 'Suspend'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'restaurants' ? (
        <div className="bg-surface border border-outline-variant rounded-lg overflow-hidden shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Restaurant</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Owner</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">FSSAI</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Type</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Violations</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-body-sm">
              {restaurants.map((r) => (
                <tr key={r._id}>
                  <td className="px-gutter-md py-3 font-medium text-on-surface">{r.restaurantName}</td>
                  <td className="px-gutter-md py-3">{r.ownerName}</td>
                  <td className="px-gutter-md py-3 font-mono">{r.foodSafetyLicenseNumber}</td>
                  <td className="px-gutter-md py-3 capitalize">{r.restaurantType}</td>
                  <td className="px-gutter-md py-3 tabular-nums">
                    <span
                      className={`font-semibold ${
                        (r.violationCount || 0) > 0 ? 'text-error' : 'text-on-surface-variant'
                      }`}
                    >
                      {r.violationCount || 0}
                    </span>
                  </td>
                  <td className="px-gutter-md py-3">
                    <StatusBadge status={r.verificationStatus} />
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
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Organization</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Contact Person</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Reg ID</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Type</th>
                <th className="px-gutter-md py-3 font-label text-label-md text-on-surface-variant">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-body-sm">
              {ngos.map((n) => (
                <tr key={n._id}>
                  <td className="px-gutter-md py-3 font-medium text-on-surface">
                    {n.ngoDetails?.organizationName || n.name}
                  </td>
                  <td className="px-gutter-md py-3">{n.ngoDetails?.contactPerson}</td>
                  <td className="px-gutter-md py-3 font-mono">{n.ngoDetails?.registrationNumber}</td>
                  <td className="px-gutter-md py-3 capitalize">{n.ngoDetails?.organizationType}</td>
                  <td className="px-gutter-md py-3">
                    <StatusBadge status={n.verificationStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PortalLayout>
  );
};

export default AdminUsersPage;
