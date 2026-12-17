import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import CustomerLayout from '../../layouts/CustomerLayout';
import ImageUploader from '../../components/ImageUploader';
import { PasswordInput, StatusBadge, Button } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import authService from '../../services/authService';
import orderService from '../../services/orderService';
import complaintService from '../../services/complaintService';
import { uploadImageToCloudinary } from '../../services/uploadService';
import { extractErrorMessage, resolveAssetUrl } from '../../services/api';
import { formatCurrency, formatDateTime, getInitials } from '../../utils/formatters';

const evaluatePasswordStrength = (pw = '') => {
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  if (score <= 1) return { label: 'Weak', color: 'text-error' };
  if (score === 2) return { label: 'Fair', color: 'text-on-warning-container' };
  if (score === 3) return { label: 'Good', color: 'text-primary' };
  return { label: 'Strong', color: 'text-primary-forest' };
};

export const CustomerProfilePage = () => {
  const { user, refreshUser, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [address, setAddress] = useState(user?.address || '');
  const [imageFile, setImageFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPw, setChangingPw] = useState(false);

  const [stats, setStats] = useState({ activeOrders: 0, completedPurchases: 0, moneySaved: 0 });
  const [complaints, setComplaints] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);

  useEffect(() => {
    const loadExtras = async () => {
      try {
        const [dashRes, cmpRes, ordRes] = await Promise.all([
          authService.getUserDashboard(),
          complaintService.getMyComplaints(),
          orderService.getMyOrders({ limit: 5 }),
        ]);
        setStats(dashRes.data || {});
        setComplaints(cmpRes.data?.complaints || []);
        setRecentOrders(ordRes.data?.orders || []);
      } catch {
        // Non-blocking
      }
    };
    loadExtras();
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('name', name);
      fd.append('phone', phone);
      fd.append('address', address);
      if (imageFile) {
        const uploaded = await uploadImageToCloudinary(imageFile, 'surplusguard/profiles');
        if (uploaded.fallbackToMultipart) {
          fd.append('profileImage', imageFile);
        } else {
          fd.append('profileImage', uploaded.url);
          fd.append('profileImageMetadata', JSON.stringify(uploaded.metadata));
        }
      }

      await authService.updateProfile(fd);
      await refreshUser();
      showToast('Profile updated successfully.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update profile.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      showToast('New password must be at least 8 characters long.', 'error');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      showToast('New password and confirmation do not match.', 'error');
      return;
    }
    setChangingPw(true);
    try {
      await authService.changePassword({ currentPassword, newPassword });
      await refreshUser();
      showToast('Password changed and session refreshed.', 'success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to change password.'), 'error');
    } finally {
      setChangingPw(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <CustomerLayout>
      <div className="max-w-5xl w-full mx-auto px-gutter-md lg:px-gutter-lg py-gutter-lg flex flex-col gap-gutter-lg">
        {/* Profile Header */}
        <section className="bg-surface border border-outline-variant rounded-xl p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md shadow-sm">
          <div className="flex items-center gap-gutter-md">
            {user?.profileImage ? (
              <img
                src={resolveAssetUrl(user.profileImage)}
                alt={user.name}
                className="w-16 h-16 rounded-full object-cover border border-outline-variant"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-primary-container text-on-primary-container font-headline text-headline-md flex items-center justify-center">
                {getInitials(user?.name)}
              </div>
            )}
            <div>
              <h1 className="font-headline text-headline-md text-on-surface">{user?.name}</h1>
              <p className="text-body-sm text-on-surface-variant">
                {user?.email} • {user?.phone}
              </p>
              <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                Money Saved: {formatCurrency(stats.moneySaved)} ({stats.completedPurchases || 0}{' '}
                completed orders)
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="px-gutter-md py-2 rounded border border-error text-error font-label text-label-md hover:bg-error-container"
          >
            Sign Out
          </button>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-start">
          {/* Edit Profile */}
          <form
            onSubmit={handleSaveProfile}
            className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
          >
            <h2 className="font-headline text-title-lg text-on-surface">Personal Details</h2>
            <ImageUploader
              label="Profile Image"
              currentImageUrl={user?.profileImage}
              onFileSelect={setImageFile}
            />
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Full Name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Phone</span>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Address</span>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
              />
            </label>
            <button
              type="submit"
              disabled={saving}
              className="self-start bg-primary text-on-primary px-gutter-lg py-2.5 rounded font-label text-label-md hover:bg-on-primary-container disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </form>

          {/* Change Password & Complaints */}
          <div className="flex flex-col gap-gutter-lg">
            <form
              onSubmit={handleChangePassword}
              className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
            >
              <h2 className="font-headline text-title-lg text-on-surface">Security &amp; Password</h2>
              <PasswordInput
                label="Current Password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
              <div>
                <PasswordInput
                  label="New Password (min 8 chars)"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                {newPassword && (
                  <p className={`text-label-sm mt-1 font-label ${evaluatePasswordStrength(newPassword).color}`}>
                    Password strength: {evaluatePasswordStrength(newPassword).label}
                  </p>
                )}
              </div>
              <PasswordInput
                label="Confirm New Password"
                required
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
              />
              <Button type="submit" variant="outline" loading={changingPw} className="self-start">
                Change Password
              </Button>
            </form>

            <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-lg text-on-surface">Recent Order History</h2>
                <Link to="/customer/orders" className="font-label text-label-sm text-primary hover:underline">
                  View All
                </Link>
              </div>
              {recentOrders.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">No orders placed yet.</p>
              ) : (
                <div className="divide-y divide-outline-variant">
                  {recentOrders.map((ord) => (
                    <div key={ord._id} className="py-2 flex items-center justify-between gap-2 text-body-sm">
                      <div>
                        <span className="font-mono font-semibold text-on-surface">{ord.orderId}</span>
                        <span className="text-on-surface-variant block">
                          {ord.restaurantId?.restaurantName || 'Restaurant'} • {formatDateTime(ord.createdAt)}
                        </span>
                      </div>
                      <div className="text-right flex flex-col items-end gap-1">
                        <span className="font-semibold tabular-nums">{formatCurrency(ord.totalAmount)}</span>
                        <StatusBadge status={ord.orderStatus} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
              <h2 className="font-headline text-title-lg text-on-surface">My Reported Issues</h2>
              {complaints.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">No complaints submitted.</p>
              ) : (
                <div className="divide-y divide-outline-variant">
                  {complaints.map((c) => (
                    <div key={c._id} className="py-gutter-sm">
                      <div className="flex items-center justify-between text-body-sm">
                        <strong className="capitalize text-on-surface">
                          {c.category.replace(/_/g, ' ')}
                        </strong>
                        <StatusBadge status={c.status} />
                      </div>
                      <p className="text-body-sm text-on-surface-variant mt-0.5">{c.description}</p>
                      {c.adminResponse && (
                        <p className="text-body-sm text-primary mt-0.5">
                          Admin: {c.adminResponse}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </CustomerLayout>
  );
};

export default CustomerProfilePage;
