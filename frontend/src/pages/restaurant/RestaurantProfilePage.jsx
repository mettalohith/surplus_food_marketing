import { useEffect, useState } from 'react';
import PortalLayout from '../../layouts/PortalLayout';
import ImageUploader from '../../components/ImageUploader';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import restaurantService from '../../services/restaurantService';
import reviewService from '../../services/reviewService';
import marketplacePlusService from '../../services/marketplacePlusService';
import { uploadImageToCloudinary } from '../../services/uploadService';
import { extractErrorMessage, resolveAssetUrl } from '../../services/api';
import { toLocalDateTimeInputValue } from '../../utils/formatters';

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
  const [slots, setSlots] = useState([]);
  const [slotForm, setSlotForm] = useState({
    slotLabel: '6:30 PM - 7:30 PM',
    startTime: toLocalDateTimeInputValue(new Date(Date.now() + 3600000)),
    endTime: toLocalDateTimeInputValue(new Date(Date.now() + 7200000)),
    maxCapacity: 10,
  });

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
      marketplacePlusService
        .getMyPickupSlots()
        .then((res) => setSlots(res.data?.slots || []))
        .catch(() => {});
    }
  }, [restaurant]);

  const handleCreateSlot = async (e) => {
    e.preventDefault();
    try {
      const res = await marketplacePlusService.createPickupSlot({
        slotLabel: slotForm.slotLabel,
        startTime: new Date(slotForm.startTime).toISOString(),
        endTime: new Date(slotForm.endTime).toISOString(),
        maxCapacity: Number(slotForm.maxCapacity),
      });
      setSlots((prev) => [...prev, res.data?.slot]);
      showToast('Pickup slot created!', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to create pickup slot.'), 'error');
    }
  };

  const handleDeleteSlot = async (id) => {
    try {
      await marketplacePlusService.deletePickupSlot(id);
      setSlots((prev) => prev.filter((s) => s._id !== id));
      showToast('Pickup slot removed.', 'info');
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to remove pickup slot.'), 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (imageFile) {
        const uploaded = await uploadImageToCloudinary(imageFile, 'surplusguard/restaurants');
        if (uploaded.fallbackToMultipart) {
          fd.append('profileImage', imageFile);
        } else {
          fd.append('profileImage', uploaded.url);
          fd.append('profileImageMetadata', JSON.stringify(uploaded.metadata));
        }
      }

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
            ['verified', 'demo_verified'].includes(restaurant?.verificationStatus)
              ? 'bg-success-container text-on-success-container'
              : 'bg-warning-container text-on-warning-container'
          }`}
        >
          {restaurant?.verificationStatus === 'demo_verified'
            ? 'Demo Verified'
            : restaurant?.verificationStatus || 'pending'}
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

        <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
          <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <h3 className="font-headline text-title-lg text-on-surface">Smart Pickup Slots</h3>
            <form onSubmit={handleCreateSlot} className="grid grid-cols-1 gap-gutter-sm">
              <input
                type="text"
                required
                value={slotForm.slotLabel}
                onChange={(e) => setSlotForm((p) => ({ ...p, slotLabel: e.target.value }))}
                placeholder="Slot label (e.g. 7:00 PM - 8:00 PM)"
                className="rounded border border-outline-variant px-3 py-1.5 text-body-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="datetime-local"
                  required
                  value={slotForm.startTime}
                  onChange={(e) => setSlotForm((p) => ({ ...p, startTime: e.target.value }))}
                  className="rounded border border-outline-variant px-2 py-1.5 text-body-sm"
                />
                <input
                  type="datetime-local"
                  required
                  value={slotForm.endTime}
                  onChange={(e) => setSlotForm((p) => ({ ...p, endTime: e.target.value }))}
                  className="rounded border border-outline-variant px-2 py-1.5 text-body-sm"
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  required
                  value={slotForm.maxCapacity}
                  onChange={(e) => setSlotForm((p) => ({ ...p, maxCapacity: e.target.value }))}
                  className="w-28 rounded border border-outline-variant px-2 py-1.5 text-body-sm"
                />
                <button
                  type="submit"
                  className="flex-1 bg-primary text-on-primary py-1.5 rounded font-label text-label-sm"
                >
                  Add Pickup Slot
                </button>
              </div>
            </form>
            {slots.length === 0 ? (
              <p className="text-body-sm text-on-surface-variant">No custom pickup slots configured.</p>
            ) : (
              <div className="divide-y divide-outline-variant">
                {slots.map((s) => (
                  <div key={s._id} className="py-2 flex items-center justify-between text-body-sm">
                    <div>
                      <strong className="text-on-surface">{s.slotLabel}</strong>
                      <span className="block text-on-surface-variant">
                        Booked: {s.bookedCount} / {s.maxCapacity}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteSlot(s._id)}
                      className="text-error font-label text-label-sm hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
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
      </div>
    </PortalLayout>
  );
};

export default RestaurantProfilePage;
