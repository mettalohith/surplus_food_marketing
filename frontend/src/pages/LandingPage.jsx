import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, getRoleDashboardPath } from '../context/AuthContext';
import { useLocationContext } from '../context/LocationContext';
import foodService from '../services/foodService';
import FoodCard from '../components/FoodCard';
import LoadingSpinner from '../components/LoadingSpinner';
import ErrorBanner from '../components/ErrorBanner';
import LocationSelectorBar from '../components/LocationSelectorBar';
import { extractErrorMessage } from '../services/api';
import { formatTime } from '../utils/formatters';

export const LandingPage = () => {
  const { isAuthenticated, user } = useAuth();
  const { currentCoords } = useLocationContext();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [discounted, setDiscounted] = useState([]);
  const [donations, setDonations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');

  const loadPreview = useCallback(async () => {
    setLoading(true);
    setApiError('');
    const [discRes, donRes] = await Promise.allSettled([
      foodService.getDiscounted({ limit: 6 }),
      foodService.getDonations({ limit: 4 }),
    ]);

    if (discRes.status === 'fulfilled') {
      setDiscounted(discRes.value.data?.listings || []);
    } else {
      setApiError(
        extractErrorMessage(discRes.reason, 'Unable to load food listings from server.')
      );
    }

    if (donRes.status === 'fulfilled') {
      setDonations(donRes.value.data?.listings || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  return (
    <div className="bg-background text-on-background font-body min-h-screen flex flex-col">
      {/* Public Header */}
      <header className="sticky top-0 z-30 bg-surface border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg h-16 flex items-center justify-between gap-gutter-md">
          <Link to="/" className="flex items-center gap-gutter-sm">
            <span className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                eco
              </span>
            </span>
            <div>
              <span className="font-headline text-title-lg text-on-surface block leading-none">
                SurplusGuard
              </span>
              <span className="font-label text-label-sm text-primary block">Waste Nothing</span>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-gutter-lg" aria-label="Primary navigation">
            <Link to="/" className="font-label text-label-lg text-primary">
              Home
            </Link>
            <Link
              to="/explore"
              className="font-label text-label-lg text-on-surface-variant hover:text-primary transition-colors"
            >
              Explore Food
            </Link>
            <Link
              to={user?.role === 'ngo' ? '/ngo/find-food' : '/register'}
              className="font-label text-label-lg text-on-surface-variant hover:text-primary transition-colors"
            >
              Donate Food
            </Link>
            <a
              href="#how-it-works"
              className="font-label text-label-lg text-on-surface-variant hover:text-primary transition-colors"
            >
              How It Works
            </a>
            <a
              href="#about-us"
              className="font-label text-label-lg text-on-surface-variant hover:text-primary transition-colors"
            >
              About Us
            </a>
          </nav>

          <div className="hidden sm:flex items-center gap-gutter-sm">
            {isAuthenticated ? (
              <Link
                to={getRoleDashboardPath(user?.role)}
                className="px-gutter-lg py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-on-primary-container transition-colors"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-gutter-md py-2 rounded font-label text-label-lg text-on-surface hover:bg-surface-container transition-colors"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="px-gutter-lg py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:bg-on-primary-container transition-colors"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="lg:hidden w-10 h-10 rounded border border-outline-variant flex items-center justify-center text-on-surface"
          >
            <span className="material-symbols-outlined">menu</span>
          </button>
        </div>

        {mobileOpen && (
          <div className="lg:hidden bg-surface border-t border-outline-variant px-gutter-md py-gutter-md flex flex-col gap-gutter-sm">
            <Link to="/" className="py-2 font-label text-label-lg text-primary">
              Home
            </Link>
            <Link to="/explore" className="py-2 font-label text-label-lg text-on-surface-variant">
              Explore Food
            </Link>
            <Link to="/register" className="py-2 font-label text-label-lg text-on-surface-variant">
              Donate Food
            </Link>
            <a href="#how-it-works" className="py-2 font-label text-label-lg text-on-surface-variant">
              How It Works
            </a>
            <div className="flex gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
              <Link
                to="/login"
                className="flex-1 text-center py-2.5 rounded border border-outline-variant font-label text-label-lg text-on-surface"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="flex-1 text-center py-2.5 rounded bg-primary text-on-primary font-label text-label-lg"
              >
                Get Started
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="py-gutter-xl lg:py-section bg-surface border-b border-outline-variant">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-6 flex flex-col gap-gutter-lg">
              <div className="inline-flex items-center gap-gutter-xs self-start px-gutter-md py-1.5 rounded-full bg-primary-container text-on-primary-container">
                <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                  verified
                </span>
                <span className="font-label text-label-md">
                  Buy for Less. Donate for Free. Waste Nothing.
                </span>
              </div>
              <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-on-surface text-balance">
                Good Food Deserves a Second Chance.
              </h1>
              <p className="text-body-lg text-on-surface-variant max-w-prose text-pretty">
                Discover affordable surplus meals or help feed people in need. Together, we can
                reduce food waste, one meal at a time.
              </p>
              <div className="flex flex-wrap items-center gap-gutter-md">
                <Link
                  to="/explore"
                  className="inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary px-gutter-lg py-3.5 rounded font-label text-label-lg hover:bg-on-primary-container transition-colors"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    explore
                  </span>
                  <span>Explore Nearby Food</span>
                </Link>
                <Link
                  to={user?.role === 'restaurant' ? '/restaurant/add-listing' : '/register'}
                  className="inline-flex items-center justify-center gap-gutter-sm bg-surface text-primary border border-primary px-gutter-lg py-3.5 rounded font-label text-label-lg hover:bg-primary-container transition-colors"
                >
                  <span>List Surplus Food</span>
                </Link>
              </div>
              <div className="flex flex-wrap items-center gap-gutter-lg pt-gutter-sm text-body-sm text-on-surface-variant">
                <span className="inline-flex items-center gap-gutter-xs">
                  <span className="material-symbols-outlined text-primary text-title-md" aria-hidden="true">
                    check_circle
                  </span>
                  Verified FSSAI Partner Kitchens
                </span>
                <span className="inline-flex items-center gap-gutter-xs">
                  <span className="material-symbols-outlined text-primary text-title-md" aria-hidden="true">
                    check_circle
                  </span>
                  Zero-Cost NGO Collections
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative rounded-xl overflow-hidden border border-outline-variant shadow-md bg-surface-container">
                <div className="h-72 sm:h-80 bg-gradient-to-br from-primary-container via-surface-container-low to-discount-highlight flex flex-col items-center justify-center p-gutter-xl text-center gap-gutter-md">
                  <span className="w-20 h-20 rounded-2xl bg-primary text-on-primary flex items-center justify-center shadow-sm">
                    <span className="material-symbols-outlined text-display-lg" aria-hidden="true">
                      restaurant
                    </span>
                  </span>
                  <h2 className="font-headline text-headline-md text-on-surface">
                    SurplusGuard Vijayawada Marketplace
                  </h2>
                  <p className="text-body-md text-on-surface-variant max-w-md">
                    Connecting local restaurants, bakeries, and canteens directly with customers and
                    verified NGOs before pickup deadlines.
                  </p>
                </div>
                <div className="p-gutter-md bg-surface border-t border-outline-variant grid grid-cols-2 gap-gutter-md">
                  <div className="flex items-center gap-gutter-sm">
                    <span className="w-10 h-10 rounded-md bg-discount-highlight text-on-discount-highlight flex items-center justify-center">
                      <span className="material-symbols-outlined" aria-hidden="true">
                        local_offer
                      </span>
                    </span>
                    <div>
                      <span className="font-label text-label-md text-on-surface block">
                        Up to 50% Off
                      </span>
                      <span className="text-body-sm text-on-surface-variant">Fresh surplus meals</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-gutter-sm">
                    <span className="w-10 h-10 rounded-md bg-donation-highlight text-on-donation-highlight flex items-center justify-center">
                      <span className="material-symbols-outlined" aria-hidden="true">
                        volunteer_activism
                      </span>
                    </span>
                    <div>
                      <span className="font-label text-label-md text-on-surface block">
                        Free Donations
                      </span>
                      <span className="text-body-sm text-on-surface-variant">For verified NGOs</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Live Discounted Food Marketplace Preview */}
        <section className="py-section">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg">
            <div className="flex flex-wrap items-end justify-between gap-gutter-md mb-gutter-xl">
              <div>
                <span className="inline-block px-gutter-md py-1 rounded-full bg-discount-highlight text-on-discount-highlight font-label text-label-md mb-gutter-sm">
                  Discounted Food Marketplace
                </span>
                <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
                  Fresh Meals at 50% Off Near You
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-gutter-md">
                <LocationSelectorBar compact />
                <Link
                  to="/explore"
                  className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-primary hover:underline"
                >
                  <span>Browse all deals</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_forward
                  </span>
                </Link>
              </div>
            </div>

            <ErrorBanner message={apiError} onRetry={loadPreview} />

            {loading ? (
              <LoadingSpinner label="Loading surplus deals..." />
            ) : discounted.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
                {discounted.map((item) => (
                  <FoodCard key={item._id} listing={item} userCoords={currentCoords} />
                ))}
              </div>
            ) : (
              <div className="bg-surface border border-outline-variant rounded-lg p-gutter-lg text-center text-body-md text-on-surface-variant">
                Seed the database (`npm run seed`) or register a verified restaurant to publish live
                discounted deals.
              </div>
            )}
          </div>
        </section>

        {/* Community Donations Preview */}
        <section className="py-section bg-surface-container-low border-y border-outline-variant">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg">
            <div className="flex flex-wrap items-end justify-between gap-gutter-md mb-gutter-xl">
              <div>
                <span className="inline-block px-gutter-md py-1 rounded-full bg-donation-highlight text-on-donation-highlight font-label text-label-md mb-gutter-sm">
                  Verified NGO &amp; Orphanage Channel
                </span>
                <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
                  Community Donations for Verified NGOs
                </h2>
              </div>
              <Link
                to={user?.role === 'ngo' ? '/ngo/find-food' : '/register'}
                className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-primary hover:underline"
              >
                <span>{user?.role === 'ngo' ? 'Browse free donations' : 'Register NGO'}</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            </div>

            {donations.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
                {donations.map((d) => (
                  <article
                    key={d._id}
                    className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-md shadow-sm"
                  >
                    <div className="flex flex-col gap-gutter-xs">
                      <span className="self-start px-2.5 py-0.5 rounded-full bg-donation-highlight text-on-donation-highlight font-label text-label-sm">
                        FREE DONATION • {d.quantityAvailable} {d.quantityUnit}
                      </span>
                      <h3 className="font-headline text-title-lg text-on-surface">{d.foodName}</h3>
                      <p className="text-body-sm text-on-surface-variant">
                        {d.restaurantId?.restaurantName || 'Verified Restaurant'} • Pickup by{' '}
                        {formatTime(d.pickupDeadline)}
                      </p>
                      <p className="text-body-md text-on-surface-variant">{d.description}</p>
                    </div>
                    <Link
                      to={user?.role === 'ngo' ? `/ngo/donations/${d._id}` : '/login'}
                      className="self-start px-gutter-lg py-2.5 rounded bg-primary text-on-primary font-label text-label-md hover:bg-on-primary-container transition-colors"
                    >
                      {user?.role === 'ngo' ? 'Request Donation' : 'Sign in as NGO to Request'}
                    </Link>
                  </article>
                ))}
              </div>
            ) : (
              <div className="bg-surface border border-outline-variant rounded-lg p-gutter-lg text-center text-body-md text-on-surface-variant">
                Verified NGOs and orphanages can browse and request free donations once published.
              </div>
            )}
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="py-section">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg">
            <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface text-center mb-gutter-xl">
              How SurplusGuard Works
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
              <div className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                <span className="w-11 h-11 rounded-md bg-discount-highlight text-on-discount-highlight flex items-center justify-center">
                  <span className="material-symbols-outlined">storefront</span>
                </span>
                <h3 className="font-headline text-title-lg text-on-surface">
                  1. Kitchens Publish Surplus
                </h3>
                <p className="text-body-md text-on-surface-variant">
                  Verified restaurants, bakeries, and hotels list fresh surplus food either at
                  discounted prices or as free NGO donations with clear pickup deadlines.
                </p>
              </div>
              <div className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                <span className="w-11 h-11 rounded-md bg-primary-container text-on-primary-container flex items-center justify-center">
                  <span className="material-symbols-outlined">shopping_bag</span>
                </span>
                <h3 className="font-headline text-title-lg text-on-surface">
                  2. Customers &amp; NGOs Claim
                </h3>
                <p className="text-body-md text-on-surface-variant">
                  Customers purchase discounted meals online or at pickup, while verified NGOs
                  request free donations for shelters and orphanages.
                </p>
              </div>
              <div className="bg-surface border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
                <span className="w-11 h-11 rounded-md bg-success-container text-on-success-container flex items-center justify-center">
                  <span className="material-symbols-outlined">qr_code_2</span>
                </span>
                <h3 className="font-headline text-title-lg text-on-surface">
                  3. OTP / QR Verified Pickup
                </h3>
                <p className="text-body-md text-on-surface-variant">
                  Every order and donation generates a unique pickup code so restaurants verify
                  collections cleanly before the food deadline expires.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* About Us */}
        <section id="about-us" className="py-gutter-xl bg-surface border-t border-outline-variant">
          <div className="max-w-5xl mx-auto px-gutter-md lg:px-gutter-lg text-center flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-md text-on-surface">
              Built for Transparent Zero-Waste Impact
            </h2>
            <p className="text-body-md text-on-surface-variant">
              SurplusGuard connects Vijayawada kitchens, local diners, and verified charitable
              organizations with strict food-safety declarations, explicit pickup deadlines, and real
              completed transaction tracking.
            </p>
          </div>
        </section>
      </main>

      <footer className="bg-surface border-t border-outline-variant py-gutter-lg text-center text-body-sm text-on-surface-variant">
        SurplusGuard — Buy for Less. Donate for Free. Waste Nothing.
      </footer>
    </div>
  );
};

export default LandingPage;
