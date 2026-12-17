import { useEffect, useState } from 'react';
import PortalLayout from '../../layouts/PortalLayout';
import ImageUploader from '../../components/ImageUploader';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import ngoService from '../../services/ngoService';
import donationService from '../../services/donationService';
import { uploadImageToCloudinary } from '../../services/uploadService';
import { extractErrorMessage, resolveAssetUrl } from '../../services/api';
import { formatDateTime } from '../../utils/formatters';

export const NgoProfilePage = () => {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();

  const [form, setForm] = useState({
    organizationName: user?.ngoDetails?.organizationName || user?.name || '',
    organizationType: user?.ngoDetails?.organizationType || 'ngo',
    contactPerson: user?.ngoDetails?.contactPerson || '',
    phone: user?.phone || '',
    address: user?.address || '',
  });
  const [imageFile, setImageFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    donationService
      .getMyRequests({ status: 'completed', limit: 20 })
      .then((res) => setHistory(res.data?.requests || []))
      .catch(() => {});
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('name', form.organizationName);
      fd.append('organizationName', form.organizationName);
      fd.append('organizationType', form.organizationType);
      fd.append('contactPerson', form.contactPerson);
      fd.append('phone', form.phone);
      fd.append('address', form.address);
      if (imageFile) {
        const uploaded = await uploadImageToCloudinary(imageFile, 'surplusguard/profiles');
        if (uploaded.fallbackToMultipart) {
          fd.append('profileImage', imageFile);
        } else {
          fd.append('profileImage', uploaded.url);
          fd.append('profileImageMetadata', JSON.stringify(uploaded.metadata));
        }
      }

      await ngoService.updateProfile(fd);
      await refreshUser();
      showToast('Organization profile updated successfully!', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update NGO profile.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalLayout portalType="ngo" title="Organization Profile">
      <div className="bg-surface border border-outline-variant rounded-xl p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md shadow-sm">
        <div className="flex items-center gap-gutter-md">
          {user?.profileImage ? (
            <img
              src={resolveAssetUrl(user.profileImage)}
              alt={form.organizationName}
              className="w-16 h-16 rounded-lg object-cover border border-outline-variant"
            />
          ) : (
            <div className="w-16 h-16 rounded-lg bg-donation-highlight text-on-donation-highlight flex items-center justify-center">
              <span className="material-symbols-outlined text-headline-md">corporate_fare</span>
            </div>
          )}
          <div>
            <h2 className="font-headline text-headline-sm text-on-surface">
              {user?.ngoDetails?.organizationName || user?.name}
            </h2>
            <p className="text-body-sm text-on-surface-variant">
              Reg ID:{' '}
              <span className="font-mono text-on-surface">
                {user?.ngoDetails?.registrationNumber || 'N/A'}
              </span>{' '}
              • {user?.email}
            </p>
          </div>
        </div>

        <span
          className={`px-3 py-1 rounded-full font-label text-label-sm capitalize ${
            ['verified', 'demo_verified'].includes(user?.verificationStatus)
              ? 'bg-success-container text-on-success-container'
              : 'bg-warning-container text-on-warning-container'
          }`}
        >
          {user?.verificationStatus === 'demo_verified'
            ? 'Demo Verified (DEMO)'
            : user?.verificationStatus || 'pending'}
        </span>
      </div>
      {user?.ngoDetails?.description && (
        <div className="bg-surface border border-outline-variant rounded-lg p-gutter-md text-body-sm text-on-surface-variant">
          <strong className="text-on-surface">Organization Mission:</strong>{' '}
          {user.ngoDetails.description}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <form
          onSubmit={handleSave}
          className="lg:col-span-6 bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md"
        >
          <h3 className="font-headline text-title-lg text-on-surface">Organization Details</h3>

          <ImageUploader
            label="NGO Profile / Logo Image"
            currentImageUrl={user?.profileImage}
            onFileSelect={setImageFile}
          />

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Organization Name</span>
            <input
              type="text"
              required
              value={form.organizationName}
              onChange={(e) => setForm((p) => ({ ...p, organizationName: e.target.value }))}
              className="rounded border border-outline-variant px-gutter-md py-2"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Organization Type</span>
            <select
              value={form.organizationType}
              onChange={(e) => setForm((p) => ({ ...p, organizationType: e.target.value }))}
              className="rounded border border-outline-variant px-gutter-md py-2"
            >
              <option value="ngo">Registered NGO</option>
              <option value="orphanage">Orphanage</option>
              <option value="shelter">Community Shelter</option>
              <option value="charity">Charitable Trust</option>
              <option value="community_kitchen">Community Kitchen</option>
            </select>
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Contact Person</span>
            <input
              type="text"
              required
              value={form.contactPerson}
              onChange={(e) => setForm((p) => ({ ...p, contactPerson: e.target.value }))}
              className="rounded border border-outline-variant px-gutter-md py-2"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Phone</span>
            <input
              type="tel"
              required
              value={form.phone}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              className="rounded border border-outline-variant px-gutter-md py-2"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Address</span>
            <input
              type="text"
              required
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              className="rounded border border-outline-variant px-gutter-md py-2"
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

        <section className="lg:col-span-6 bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <h3 className="font-headline text-title-lg text-on-surface">
            Completed Donation History
          </h3>
          {history.length === 0 ? (
            <p className="text-body-sm text-on-surface-variant">
              No completed food collections recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-outline-variant">
              {history.map((item) => (
                <div key={item._id} className="py-gutter-sm">
                  <div className="flex items-center justify-between">
                    <strong className="font-title text-title-sm text-on-surface">
                      {item.foodListingId?.foodName} ({item.requestedQuantity}{' '}
                      {item.foodListingId?.quantityUnit || 'units'})
                    </strong>
                    <span className="font-mono text-body-sm text-primary">{item.donationId}</span>
                  </div>
                  <p className="text-body-sm text-on-surface-variant">
                    {item.restaurantId?.restaurantName} • {item.numberOfBeneficiaries} beneficiaries
                    • {formatDateTime(item.completedAt || item.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </PortalLayout>
  );
};

export default NgoProfilePage;
