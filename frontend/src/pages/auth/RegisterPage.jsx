import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth, getRoleDashboardPath } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Alert, Button, Input, PasswordInput, Select } from '../../components/ui';
import { extractErrorMessage } from '../../services/api';
import locationService from '../../services/locationService';
import { POPULAR_LOCATIONS } from '../../utils/formatters';

const CITY_PRESETS = POPULAR_LOCATIONS.filter((l) => Array.isArray(l.coords));

export const RegisterPage = () => {
  const { register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialRoleParam = searchParams.get('role');
  const [role, setRole] = useState(
    ['customer', 'restaurant', 'ngo', 'admin'].includes(initialRoleParam)
      ? initialRoleParam
      : 'customer'
  );
  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    address: '',
    locationIdx: 0,
    customCoords: null,
    // Restaurant
    restaurantName: '',
    restaurantType: 'restaurant',
    ownerName: '',
    foodSafetyLicenseNumber: '',
    // NGO
    organizationName: '',
    organizationType: 'ngo',
    registrationNumber: '',
    contactPerson: '',
  });

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleDetectLocation = async () => {
    setLocating(true);
    try {
      const detected = await locationService.detectRealTimeLocation();
      setForm((prev) => ({
        ...prev,
        address: detected.displayName || detected.label || prev.address,
        customCoords: detected.coords,
      }));
      showToast(`Detected location: ${detected.label}`, 'success');
    } catch (err) {
      showToast(err?.message || 'Unable to detect GPS location.', 'error');
    } finally {
      setLocating(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (role === 'admin') return;

    setError('');
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match. Please confirm your password.');
      return;
    }

    setSubmitting(true);
    try {
      const selectedLoc = CITY_PRESETS[form.locationIdx] || CITY_PRESETS[0];
      const payload = {
        name:
          role === 'ngo'
            ? form.organizationName || form.contactPerson
            : role === 'restaurant'
            ? form.ownerName
            : form.name,
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        role,
        address: form.address.trim(),
        location: {
          type: 'Point',
          coordinates: Array.isArray(form.customCoords) ? form.customCoords : selectedLoc.coords,
        },
      };

      if (role === 'restaurant') {
        payload.restaurantName = form.restaurantName.trim();
        payload.restaurantType = form.restaurantType;
        payload.ownerName = form.ownerName.trim();
        payload.foodSafetyLicenseNumber = form.foodSafetyLicenseNumber.trim();
      }

      if (role === 'ngo') {
        payload.organizationName = form.organizationName.trim();
        payload.organizationType = form.organizationType;
        payload.registrationNumber = form.registrationNumber.trim();
        payload.contactPerson = form.contactPerson.trim();
      }

      const data = await register(payload);
      showToast(
        role === 'customer'
          ? 'Account created! Welcome to SurplusGuard AI.'
          : 'Registration submitted! Account is pending admin verification.',
        'success'
      );
      navigate(getRoleDashboardPath(data.user?.role || role), { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Registration failed. Please check your details.'));
    } finally {
      setSubmitting(false);
    }
  };

  const roleCards = [
    {
      id: 'customer',
      icon: 'person',
      iconBg: 'bg-primary-container text-primary-forest',
      title: 'Customer',
      desc: 'Discover & buy discounted surplus meals nearby.',
    },
    {
      id: 'restaurant',
      icon: 'storefront',
      iconBg: 'bg-discount-highlight text-on-discount-highlight',
      title: 'Restaurant',
      desc: 'Sell surplus food or donate free meals to NGOs.',
    },
    {
      id: 'ngo',
      icon: 'volunteer_activism',
      iconBg: 'bg-muted-sage text-primary-forest',
      title: 'NGO / Orphanage',
      desc: 'Request & collect free food donations for people in need.',
    },
    {
      id: 'admin',
      icon: 'admin_panel_settings',
      iconBg: 'bg-surface-container text-on-surface-variant',
      title: 'Administrator',
      desc: 'Provisioned securely. Not open for public signup.',
    },
  ];

  return (
    <div className="bg-background text-on-background font-body min-h-screen flex flex-col">
      <header className="sg-glass border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-gutter-sm">
            <span className="w-9 h-9 rounded bg-primary-forest text-electric-lime flex items-center justify-center shadow-sm">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                eco
              </span>
            </span>
            <span className="font-headline text-title-lg text-on-surface">SurplusGuard AI</span>
          </Link>
          <Link to="/login" className="font-label text-label-md text-primary hover:underline">
            Already have an account? Login
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-md lg:px-gutter-lg py-gutter-xl flex flex-col gap-gutter-xl">
        <div className="text-center max-w-2xl mx-auto flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg-mobile sm:text-headline-lg text-on-surface">
            Join SurplusGuard AI
          </h1>
          <p className="text-body-md text-on-surface-variant">
            Select your role below to create your account and prevent food waste before it becomes waste.
          </p>
        </div>

        {/* Role Selection Cards */}
        <section aria-label="Select account role" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          {roleCards.map((c) => {
            const active = role === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setRole(c.id);
                  setError('');
                }}
                className={`text-left bg-surface rounded-lg p-gutter-md flex flex-col gap-gutter-xs transition-all ${
                  active
                    ? 'border-2 border-primary shadow-md'
                    : 'border border-outline-variant hover:border-primary shadow-sm'
                }`}
              >
                <span className={`w-10 h-10 rounded-md flex items-center justify-center ${c.iconBg}`}>
                  <span className="material-symbols-outlined" aria-hidden="true">
                    {c.icon}
                  </span>
                </span>
                <span className="font-headline text-title-md text-on-surface">{c.title}</span>
                <span className="text-body-sm text-on-surface-variant">{c.desc}</span>
              </button>
            );
          })}
        </section>

        {/* Registration Forms */}
        <section className="bg-surface border border-outline-variant rounded-xl p-gutter-lg sm:p-gutter-xl shadow-sm">
          {error && <Alert variant="error" className="mb-gutter-md">{error}</Alert>}

          {role === 'admin' ? (
            <div className="flex flex-col items-center text-center gap-gutter-md py-gutter-lg max-w-lg mx-auto">
              <span className="w-14 h-14 rounded-full bg-surface-container text-on-surface-variant flex items-center justify-center">
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  shield_lock
                </span>
              </span>
              <h2 className="font-headline text-headline-sm text-on-surface">
                Administrator Provisioning Only
              </h2>
              <p className="text-body-md text-on-surface-variant">
                Platform Administrator accounts cannot be created through open public registration.
                Admin credentials are provisioned securely by the SurplusGuard operations team.
              </p>
              <Link
                to="/login"
                className="bg-primary-forest text-warm-ivory px-gutter-lg py-2.5 rounded font-label text-label-lg hover:bg-primary transition-colors"
              >
                Go to Admin Login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <div className="md:col-span-2 mb-gutter-xs">
                <h2 className="font-headline text-headline-sm text-on-surface">
                  {role === 'customer' && 'Customer Registration'}
                  {role === 'restaurant' && 'Restaurant / Food Provider Registration'}
                  {role === 'ngo' && 'NGO / Orphanage Registration'}
                </h2>
                <p className="text-body-sm text-on-surface-variant">
                  {role === 'customer' &&
                    'Create a free account to browse discounted meals in your city.'}
                  {role === 'restaurant' &&
                    'Register your kitchen. Valid FSSAI numbers (including demo numbers in prototype mode) are supported.'}
                  {role === 'ngo' &&
                    'Register your charitable organization to request free surplus food donations.'}
                </p>
              </div>

              {role === 'customer' && (
                <Input
                  label="Full Name"
                  required
                  value={form.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder="Ananya Sharma"
                />
              )}

              {role === 'restaurant' && (
                <>
                  <Input
                    label="Restaurant Name"
                    required
                    value={form.restaurantName}
                    onChange={(e) => updateField('restaurantName', e.target.value)}
                    placeholder="Green Leaf Restaurant"
                  />
                  <Input
                    label="Owner Name"
                    required
                    value={form.ownerName}
                    onChange={(e) => updateField('ownerName', e.target.value)}
                    placeholder="Ramesh Rao"
                  />
                </>
              )}

              {role === 'ngo' && (
                <>
                  <Input
                    label="Organization Name"
                    required
                    value={form.organizationName}
                    onChange={(e) => updateField('organizationName', e.target.value)}
                    placeholder="Hope Foundation"
                  />
                  <Input
                    label="Contact Person"
                    required
                    value={form.contactPerson}
                    onChange={(e) => updateField('contactPerson', e.target.value)}
                    placeholder="Arjun Verma"
                  />
                </>
              )}

              <Input
                label="Email"
                type="email"
                required
                value={form.email}
                onChange={(e) => updateField('email', e.target.value)}
                placeholder="you@example.in"
              />

              <Input
                label="Phone Number"
                type="tel"
                required
                value={form.phone}
                onChange={(e) => updateField('phone', e.target.value)}
                placeholder="+91 98480 12345"
              />

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-md text-on-surface">
                    City Area (Geo Location)
                  </span>
                  <button
                    type="button"
                    onClick={handleDetectLocation}
                    disabled={locating}
                    className="text-label-sm font-label text-primary hover:underline disabled:opacity-60"
                  >
                    {locating ? 'Detecting...' : 'Use Live GPS'}
                  </button>
                </div>
                <Select
                  value={form.locationIdx}
                  onChange={(e) => {
                    updateField('locationIdx', Number(e.target.value));
                    updateField('customCoords', null);
                  }}
                >
                  {CITY_PRESETS.map((loc, idx) => (
                    <option key={loc.label} value={idx}>
                      {loc.label}
                    </option>
                  ))}
                </Select>
                {Array.isArray(form.customCoords) && (
                  <span className="text-label-sm text-primary">
                    Using live GPS: {form.customCoords[1].toFixed(4)}, {form.customCoords[0].toFixed(4)}
                  </span>
                )}
              </div>

              <Input
                label="Full Address"
                required
                className="md:col-span-2"
                value={form.address}
                onChange={(e) => updateField('address', e.target.value)}
                placeholder="Street, Area, City, State & PIN code"
              />

              {role === 'restaurant' && (
                <>
                  <Select
                    label="Restaurant Type"
                    value={form.restaurantType}
                    onChange={(e) => updateField('restaurantType', e.target.value)}
                  >
                    <option value="restaurant">Restaurant</option>
                    <option value="bakery">Bakery &amp; Cafe</option>
                    <option value="hotel">Hotel Kitchen</option>
                    <option value="canteen">Canteen / Catering</option>
                    <option value="cafe">Cafe</option>
                  </Select>
                  <Input
                    label="Food-Safety License (FSSAI Number)"
                    required
                    value={form.foodSafetyLicenseNumber}
                    onChange={(e) => updateField('foodSafetyLicenseNumber', e.target.value)}
                    placeholder="10124001000482"
                    inputClassName="font-mono"
                  />
                </>
              )}

              {role === 'ngo' && (
                <>
                  <Select
                    label="Organization Type"
                    value={form.organizationType}
                    onChange={(e) => updateField('organizationType', e.target.value)}
                  >
                    <option value="ngo">Registered NGO</option>
                    <option value="orphanage">Orphanage</option>
                    <option value="shelter">Community Shelter</option>
                    <option value="charity">Charitable Trust</option>
                    <option value="community_kitchen">Community Kitchen</option>
                  </Select>
                  <Input
                    label="Registration / 80G Verification ID"
                    required
                    value={form.registrationNumber}
                    onChange={(e) => updateField('registrationNumber', e.target.value)}
                    placeholder="AP/VJA/NGO/2019/0412"
                    inputClassName="font-mono"
                  />
                </>
              )}

              <PasswordInput
                label="Password (min 6 characters)"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => updateField('password', e.target.value)}
                placeholder="Create a strong password"
              />

              <PasswordInput
                label="Confirm Password"
                required
                minLength={6}
                value={form.confirmPassword}
                onChange={(e) => updateField('confirmPassword', e.target.value)}
                placeholder="Re-enter your password"
              />

              <div className="md:col-span-2 pt-gutter-sm">
                <Button type="submit" size="lg" loading={submitting} className="w-full sm:w-auto">
                  {role === 'customer'
                    ? 'Create Customer Account'
                    : role === 'restaurant'
                    ? 'Submit Restaurant Registration'
                    : 'Submit NGO Verification'}
                </Button>
              </div>
            </form>
          )}
        </section>
      </main>
    </div>
  );
};

export default RegisterPage;
