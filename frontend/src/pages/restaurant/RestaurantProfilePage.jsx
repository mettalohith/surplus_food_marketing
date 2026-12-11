import { useEffect, useState } from 'react';
import PortalLayout from '../../layouts/PortalLayout';
import ImageUploader from '../../components/ImageUploader';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import restaurantService from '../../services/restaurantService';
import reviewService from '../../services/reviewService';
import { extractErrorMessage, resolveAssetUrl } from '../../services/api';

export const RestaurantProfilePage = () => {
  const { restaurant, refreshUser } = useAuth();
  const { showToast } = useToast();

  const [form, setForm] = useState({
    restaurantName: restaurant?.restaurantName || '',
    description: restaurant?.description || '',
    restaurantType: restaurant?.restaurantType || 'restaurant',
    ownerName: restaurant?.ownerName || '',
    phone: restaurant?.phone || '',
    address: restaurant?.address || '',
    openingHours: restaurant?.openingHours || '09:00 AM - 10:00 PM',
  });
  const [imageFile, setImageFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    if (restaurant) {
      setForm({
        restaurantName: restaurant.restaurantName || '',
        description: restaurant.description || '',
        restaurantType: restaurant.restaurantType || 'restaurant',
        ownerName: restaurant.ownerName || '',
        phone: restaurant.phone || '',
        address: restaurant.address || '',
        openingHours: restaurant.openingHours || '',
      });
      reviewService
        .getByRestaurant(restaurant._id)
        .then((res) => setReviews(res.data?.reviews || []))
        .catch(() => {});
    }
  }, [restaurant]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (imageFile) fd.append('profileImage', imageFile);

      await restaurantService.updateProfile(fd);
      await refreshUser();
      showToast('Restaurant profile updated successfully!', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to update restaurant profile.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PortalLayout portalType="restaurant" title="Restaurant Profile">
      <div className="bg-surface border border-outline-variant rounded-xl p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md shadow-sm">
        <div className="flex items-center gap-gutter-md">
          {restaurant?.profileImage ? (
            <img
              src={resolveAssetUrl(restaurant.profileImage)}
              alt={restaurant.restaurantName}
              className="w-16 h-16 rounded-lg object-cover border border-outline-variant"
            />
          ) : (
            <div className="w-16 h-16 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center">
              <span className="material-symbols-outlined text-headline-md">storefront</span>
            </div>
          )}
          <div>
            <h2 className="font-headline text-headline-sm text-on-surface">
              {restaurant?.restaurantName}
            </h2>
            <p className="text-body-sm text-on-surface-variant">
              FSSAI License:{' '}
              <span className="font-mono text-on-surface">
                {restaurant?.foodSafetyLicenseNumber}
              </span>{' '}
              • Rating: ★ {restaurant?.rating || 0} ({restaurant?.totalReviews || 0} reviews)
            </p>
          </div>
        </div>

        <span
          className={`px-3 py-1 rounded-full font-label text-label-sm capitalize ${
            restaurant?.verificationStatus === 'verified'
              ? 'bg-success-container text-on-success-container'
              : 'bg-warning-container text-on-warning-container'
          }`}
        >
          {restaurant?.verificationStatus || 'pending'}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-surface border border-outline-variant rounded-lg p-gutter-lg grid grid-cols-1 sm:grid-cols-2 gap-gutter-md"
        >
          <h3 className="font-headline text-title-lg text-on-surface sm:col-span-2">
            Business &amp; Pickup Details
          </h3>

          <div className="sm:col-span-2">
            <ImageUploader
              label="Restaurant Logo / Storefront Photo"
              currentImageUrl={restaurant?.profileImage}
              onFileSelect={setImageFile}
            />
          </div>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Restaurant Name</span>
            <input
              type="text"
              required
              value={form.restaurantName}
              onChange={(e) => setForm((p) => ({ ...p, restaurantName: e.target.value }))}
              className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Owner Name</span>
            <input
              type="text"
              required
              value={form.ownerName}
              onChange={(e) => setForm((p) => ({ ...p, ownerName: e.target.value }))}
              className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Phone</span>
            <input
              type="tel"
              required
              value={form.phone}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Opening Hours</span>
            <input
              type="text"
              value={form.openingHours}
              onChange={(e) => setForm((p) => ({ ...p, openingHours: e.target.value }))}
              className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs sm:col-span-2">
            <span className="font-label text-label-md text-on-surface">Pickup Address</span>
            <input
              type="text"
              required
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs sm:col-span-2">
            <span className="font-label text-label-md text-on-surface">Description</span>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              className="rounded border border-outline-variant px-gutter-md py-2 text-body-md"
            />
          </label>

          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="bg-primary text-on-primary px-gutter-lg py-2.5 rounded font-label text-label-md hover:bg-on-primary-container disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>

        <section className="lg:col-span-5 bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <h3 className="font-headline text-title-lg text-on-surface">Customer Reviews</h3>
          {reviews.length === 0 ? (
            <p className="text-body-sm text-on-surface-variant">No customer reviews yet.</p>
          ) : (
            <div className="divide-y divide-outline-variant">
              {reviews.map((rev) => (
                <div key={rev._id} className="py-gutter-sm">
                  <div className="flex justify-between text-body-sm">
                    <strong className="text-on-surface">{rev.customerId?.name || 'Customer'}</strong>
                    <span className="text-primary font-semibold">{rev.rating} ★</span>
                  </div>
                  {rev.comment && (
                    <p className="text-body-sm text-on-surface-variant mt-0.5">{rev.comment}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </PortalLayout>
  );
};

export default RestaurantProfilePage;
