import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CustomerLayout from '../../layouts/CustomerLayout';
import ImageUploader from '../../components/ImageUploader';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import authService from '../../services/authService';
import complaintService from '../../services/complaintService';
import { extractErrorMessage, resolveAssetUrl } from '../../services/api';
import { formatCurrency, getInitials } from '../../utils/formatters';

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
  const [changingPw, setChangingPw] = useState(false);

  const [stats, setStats] = useState({ activeOrders: 0, completedPurchases: 0, moneySaved: 0 });
  const [complaints, setComplaints] = useState([]);

  useEffect(() => {
    const loadExtras = async () => {
      try {
        const [dashRes, cmpRes] = await Promise.all([
          authService.getUserDashboard(),
          complaintService.getMyComplaints(),
        ]);
        setStats(dashRes.data || {});
        setComplaints(cmpRes.data?.complaints || []);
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
      if (imageFile) fd.append('profileImage', imageFile);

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
    setChangingPw(true);
    try {
      await authService.changePassword({ currentPassword, newPassword });
      showToast('Password changed successfully.', 'success');
      setCurrentPassword('');
      setNewPassword('');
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
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Current Password</span>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">New Password</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
                />
              </label>
              <button
                type="submit"
                disabled={changingPw}
                className="self-start border border-primary text-primary px-gutter-lg py-2.5 rounded font-label text-label-md hover:bg-primary-container disabled:opacity-60"
              >
                {changingPw ? 'Updating...' : 'Change Password'}
              </button>
            </form>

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
                        <span className="px-2 py-0.5 rounded-full bg-surface-container font-label text-label-sm capitalize">
                          {c.status}
                        </span>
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
