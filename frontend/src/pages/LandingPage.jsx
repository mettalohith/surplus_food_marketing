import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, getRoleDashboardPath } from '../context/AuthContext';
import { useLocationContext } from '../context/LocationContext';
import foodService from '../services/foodService';
import FoodCard from '../components/FoodCard';
import LocationSelectorBar from '../components/LocationSelectorBar';
import ErrorBanner from '../components/ErrorBanner';
import { Accordion, CardSkeleton, StatusBadge } from '../components/ui';
import Aurora from '../components/reactbits/Aurora';
import BlurText from '../components/reactbits/BlurText';
import CountUp from '../components/reactbits/CountUp';
import FadeContent from '../components/reactbits/FadeContent';
import Magnet from '../components/reactbits/Magnet';
import ShinyText from '../components/reactbits/ShinyText';
import SpotlightCard from '../components/reactbits/SpotlightCard';
import StarBorder from '../components/reactbits/StarBorder';
import { extractErrorMessage } from '../services/api';
import { formatCurrency } from '../utils/formatters';

const FAQ_ITEMS = [
  {
    q: 'How does SurplusGuard AI verify surplus food and partner kitchens?',
    a: 'Every restaurant submits an FSSAI license number and awaits administrator approval before publishing listings. Each listing explicitly separates restaurant self-declared preparation timestamps and allergen disclosures from backend-recorded listing, order, and pickup completion timestamps.',
  },
  {
    q: 'Who can purchase discounted meals versus claim free food donations?',
    a: 'Anyone registered as a Customer can purchase discounted surplus meals (strictly priced below original retail price). Free food donations (₹0) are strictly reserved for admin-verified NGOs, orphanages, and community shelters so meals reach genuine beneficiaries.',
  },
  {
    q: 'Does SurplusGuard AI certify that food is safe to eat?',
    a: 'No. SurplusGuard AI never issues automated safety certifications. Our RAG-grounded Food Safety Advisor retrieves official FSSAI handling references with citations to assist kitchens and NGOs, while partner kitchens remain responsible for food quality and explicit safety declarations.',
  },
  {
    q: 'How are pickups and donations confirmed without double-booking?',
    a: 'Reservations use atomic database conditional updates and transactions so two customers or NGOs can never claim more units than remain. Handover is confirmed only when the restaurant verifies the unique 6-digit OTP or QR code.',
  },
];

const HERO_SHOWCASE = [
  {
    src: '/demo-food/chicken-biryani.jpg',
    title: 'Hyderabadi Chicken Biryani',
    tag: '53% OFF • Ready for Pickup',
  },
  {
    src: '/demo-food/masala-dosa.jpg',
    title: 'Masala Dosa & Vada Combo',
    tag: 'Breakfast Rescue • ₹70',
  },
  {
    src: '/demo-food/surprise-box-bakery.jpg',
    title: 'Bakery Surprise Box',
    tag: 'Allergens Disclosed',
  },
  {
    src: '/demo-food/veg-meals.jpg',
    title: 'Community Donation Meals',
    tag: '₹0 • Verified NGOs',
  },
];

export const LandingPage = () => {
  const { isAuthenticated, user } = useAuth();
  const { currentCoords } = useLocationContext();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [discounted, setDiscounted] = useState([]);
  const [donations, setDonations] = useState([]);
  const [impact, setImpact] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');

  const loadPreview = useCallback(async () => {
    setLoading(true);
    setApiError('');
    const [discRes, donRes, impactRes] = await Promise.allSettled([
      foodService.getDiscounted({ limit: 3 }),
      foodService.getDonations({ limit: 3 }),
      foodService.getPublicImpact(),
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

    if (impactRes.status === 'fulfilled') {
      setImpact(impactRes.value.data || null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  return (
    <div className="bg-background text-on-background font-body min-h-screen flex flex-col">
      {/* 1. Premium Sticky Glass Navigation */}
      <header className="sticky top-0 z-30 sg-glass border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg h-16 flex items-center justify-between gap-gutter-md">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <span className="w-9 h-9 rounded bg-primary-forest text-electric-lime flex items-center justify-center shadow-sm">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                eco
              </span>
            </span>
            <div>
              <span className="font-headline text-title-md text-on-surface block leading-none">
                SurplusGuard AI
              </span>
              <span className="font-label text-[11px] text-primary block mt-0.5">
                Prevent Food Waste
              </span>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-6" aria-label="Primary navigation">
            <Link to="/explore" className="font-label text-label-md text-on-surface-variant hover:text-primary transition-colors">
              Explore Food
            </Link>
            <Link to="/donations" className="font-label text-label-md text-on-surface-variant hover:text-primary transition-colors">
              Free Donations
            </Link>
            <a href="#how-it-works" className="font-label text-label-md text-on-surface-variant hover:text-primary transition-colors">
              How It Works
            </a>
            <a href="#trust-safety" className="font-label text-label-md text-on-surface-variant hover:text-primary transition-colors">
              Trust &amp; Safety
            </a>
            <Link to="/food-safety-advisor" className="font-label text-label-md text-on-surface-variant hover:text-primary transition-colors">
              AI Advisor
            </Link>
            <a href="#faq" className="font-label text-label-md text-on-surface-variant hover:text-primary transition-colors">
              FAQ
            </a>
          </nav>

          <div className="hidden sm:flex items-center gap-2.5">
            {isAuthenticated ? (
              <Link
                to={getRoleDashboardPath(user?.role)}
                className="px-4 py-2 rounded bg-primary-forest text-warm-ivory font-label text-label-md hover:bg-primary transition-colors shadow-sm"
              >
                Go to Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3.5 py-2 rounded font-label text-label-md text-on-surface hover:bg-surface-container transition-colors"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-primary-forest transition-colors shadow-sm"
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
            aria-expanded={mobileOpen}
            className="lg:hidden w-10 h-10 rounded border border-outline-variant bg-surface flex items-center justify-center text-on-surface"
          >
            <span className="material-symbols-outlined">{mobileOpen ? 'close' : 'menu'}</span>
          </button>
        </div>

        {mobileOpen && (
          <div className="lg:hidden bg-surface border-t border-outline-variant px-gutter-md py-gutter-md flex flex-col gap-2">
            <Link to="/explore" onClick={() => setMobileOpen(false)} className="py-2 font-label text-label-lg text-on-surface">
              Explore Food
            </Link>
            <Link to="/donations" onClick={() => setMobileOpen(false)} className="py-2 font-label text-label-lg text-on-surface">
              Free Donations
            </Link>
            <Link to="/food-safety-advisor" onClick={() => setMobileOpen(false)} className="py-2 font-label text-label-lg text-on-surface">
              AI Food Safety Advisor
            </Link>
            <a href="#how-it-works" onClick={() => setMobileOpen(false)} className="py-2 font-label text-label-lg text-on-surface-variant">
              How It Works
            </a>
            <a href="#faq" onClick={() => setMobileOpen(false)} className="py-2 font-label text-label-lg text-on-surface-variant">
              FAQ
            </a>
            <div className="flex gap-2 pt-3 border-t border-outline-variant">
              {isAuthenticated ? (
                <Link
                  to={getRoleDashboardPath(user?.role)}
                  className="flex-1 text-center py-2.5 rounded bg-primary-forest text-warm-ivory font-label text-label-md"
                >
                  Go to Dashboard
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="flex-1 text-center py-2.5 rounded border border-outline-variant font-label text-label-md text-on-surface"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    className="flex-1 text-center py-2.5 rounded bg-primary text-on-primary font-label text-label-md"
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* 2-6. Hero Section with ReactBits Aurora, BlurText, ShinyText, Magnet & Food Imagery */}
        <section className="relative overflow-hidden bg-primary-forest text-warm-ivory border-b border-primary-forest">
          <div className="absolute inset-0 pointer-events-none opacity-45 hidden md:block">
            <Aurora
              colorStops={['#123B2A', '#16865A', '#B8F36B']}
              amplitude={0.85}
              blend={0.65}
              height={0.55}
              speed={0.55}
              glow={0.45}
            />
          </div>
          <div
            className="absolute inset-0 pointer-events-none bg-gradient-to-b from-primary-forest/65 via-primary-forest/85 to-primary-forest"
            aria-hidden="true"
          />

          <div className="relative z-10 max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-6 flex flex-col gap-gutter-md">
              <div className="inline-flex items-center gap-2 self-start px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15">
                <span className="w-2 h-2 rounded-full bg-electric-lime" aria-hidden="true" />
                <ShinyText
                  text="Prevent Food Waste Before It Becomes Waste."
                  color="#DDE9DD"
                  shineColor="#B8F36B"
                  speed={3}
                  className="font-label text-label-md"
                />
              </div>

              <BlurText
                text="Good Food Deserves a Second Chance."
                animateBy="words"
                delay={70}
                direction="top"
                blur={8}
                trigger="load"
                className="font-display text-display-lg-mobile lg:text-display-lg text-warm-ivory"
              />

              <p className="text-body-lg text-muted-sage max-w-prose leading-relaxed">
                Discover affordable surplus meals, connect restaurants with people in need, and turn
                food that might go to waste into meaningful opportunities.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Magnet padding={50} magnetStrength={4}>
                  <Link
                    to="/explore"
                    className="inline-flex items-center justify-center gap-2 bg-electric-lime text-primary-forest px-6 py-3.5 rounded font-label text-label-lg hover:brightness-95 transition-all shadow-md"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      explore
                    </span>
                    <span>Explore Surplus Food</span>
                  </Link>
                </Magnet>

                <Link
                  to={user?.role === 'restaurant' ? '/restaurant/add-listing' : '/register?role=restaurant'}
                  className="inline-flex items-center justify-center gap-2 bg-white/10 text-warm-ivory border border-white/25 px-6 py-3.5 rounded font-label text-label-lg hover:bg-white/20 transition-colors"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    storefront
                  </span>
                  <span>Join as Restaurant</span>
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-3 text-body-sm text-muted-sage">
                <span className="inline-flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-electric-lime text-[18px]" aria-hidden="true">
                    verified
                  </span>
                  FSSAI-Reviewed Partner Kitchens
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-electric-lime text-[18px]" aria-hidden="true">
                    volunteer_activism
                  </span>
                  ₹0 Verified NGO Collections
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-electric-lime text-[18px]" aria-hidden="true">
                    qr_code_2
                  </span>
                  OTP &amp; QR Handover
                </span>
              </div>
            </div>

            {/* Food-Related Visual Grid */}
            <div className="lg:col-span-6">
              <div className="grid grid-cols-2 gap-3.5">
                {HERO_SHOWCASE.map((card, i) => (
                  <div
                    key={card.title}
                    className={`group relative rounded-xl overflow-hidden border border-white/15 bg-primary-forest/60 shadow-md ${
                      i % 2 === 1 ? 'sm:translate-y-4' : ''
                    }`}
                  >
                    <img
                      src={card.src}
                      alt={card.title}
                      className="w-full h-40 sm:h-48 object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-charcoal/90 via-charcoal/20 to-transparent" />
                    <div className="absolute bottom-2.5 inset-x-3 text-warm-ivory">
                      <span className="inline-block px-2 py-0.5 rounded-full bg-electric-lime text-primary-forest font-label text-[10px] mb-1">
                        {card.tag}
                      </span>
                      <p className="font-headline text-title-sm leading-tight truncate">{card.title}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 7. Real-Time Impact Statistics from MongoDB */}
        <section className="bg-surface border-b border-outline-variant py-10">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
              <div>
                <span className="font-label text-label-sm uppercase tracking-wider text-primary">
                  Verified Platform Telemetry
                </span>
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Real Completed Rescue Metrics
                </h2>
              </div>
              <span className="text-body-sm text-on-surface-variant">
                Counted strictly from completed MongoDB pickups &amp; verified partners
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-gutter-md">
              <div className="p-gutter-md rounded-lg bg-surface-container-low border border-outline-variant">
                <span className="text-body-sm text-on-surface-variant block">Active Surplus Listings</span>
                <p className="font-headline text-headline-md text-primary-forest mt-1 tabular-nums">
                  <CountUp to={impact?.activeListings ?? 0} separator="," duration={1} />
                </p>
              </div>
              <div className="p-gutter-md rounded-lg bg-surface-container-low border border-outline-variant">
                <span className="text-body-sm text-on-surface-variant block">Meals Rescued (Completed)</span>
                <p className="font-headline text-headline-md text-primary mt-1 tabular-nums">
                  <CountUp to={impact?.mealsRescuedCount ?? 0} separator="," duration={1} />
                </p>
              </div>
              <div className="p-gutter-md rounded-lg bg-surface-container-low border border-outline-variant">
                <span className="text-body-sm text-on-surface-variant block">Verified Kitchens</span>
                <p className="font-headline text-headline-md text-primary-forest mt-1 tabular-nums">
                  <CountUp to={impact?.verifiedRestaurants ?? 0} separator="," duration={1} />
                </p>
              </div>
              <div className="p-gutter-md rounded-lg bg-surface-container-low border border-outline-variant">
                <span className="text-body-sm text-on-surface-variant block">Verified NGO Partners</span>
                <p className="font-headline text-headline-md text-primary-forest mt-1 tabular-nums">
                  <CountUp to={impact?.verifiedNgos ?? 0} separator="," duration={1} />
                </p>
              </div>
              <div className="col-span-2 lg:col-span-1 p-gutter-md rounded-lg bg-discount-highlight border border-accent/40">
                <span className="text-body-sm text-on-discount-highlight block">Customer Savings</span>
                <p className="font-headline text-headline-md text-on-discount-highlight mt-1 tabular-nums">
                  {formatCurrency(impact?.customerSavings ?? 0)}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 8. How It Works */}
        <section id="how-it-works" className="py-section">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg">
            <div className="text-center max-w-2xl mx-auto mb-10">
              <span className="font-label text-label-sm uppercase tracking-wider text-primary">
                End-to-End Redistribution
              </span>
              <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface mt-1">
                How SurplusGuard AI Works
              </h2>
            </div>

            <FadeContent duration={0.6} stagger={0.12} threshold={0.15} className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
              <div className="bg-surface border border-outline-variant rounded-xl p-gutter-lg shadow-sm flex flex-col gap-3">
                <span className="w-11 h-11 rounded-lg bg-discount-highlight text-on-discount-highlight flex items-center justify-center">
                  <span className="material-symbols-outlined">storefront</span>
                </span>
                <h3 className="font-headline text-title-lg text-on-surface">1. Kitchens Publish Surplus</h3>
                <p className="text-body-md text-on-surface-variant">
                  Verified restaurants, bakeries, and hotels upload photos (with optional AI vision
                  and voice draft assistance), declare preparation &amp; storage details, and set
                  explicit pickup deadlines.
                </p>
              </div>

              <div className="bg-surface border border-outline-variant rounded-xl p-gutter-lg shadow-sm flex flex-col gap-3">
                <span className="w-11 h-11 rounded-lg bg-primary-container text-primary-forest flex items-center justify-center">
                  <span className="material-symbols-outlined">shopping_bag</span>
                </span>
                <h3 className="font-headline text-title-lg text-on-surface">2. Customers &amp; NGOs Claim</h3>
                <p className="text-body-md text-on-surface-variant">
                  Customers reserve discounted meals atomically—individually or in group orders—while
                  verified NGOs claim ₹0 bulk food donations with split allocation support.
                </p>
              </div>

              <div className="bg-surface border border-outline-variant rounded-xl p-gutter-lg shadow-sm flex flex-col gap-3">
                <span className="w-11 h-11 rounded-lg bg-primary-forest text-electric-lime flex items-center justify-center">
                  <span className="material-symbols-outlined">qr_code_2</span>
                </span>
                <h3 className="font-headline text-title-lg text-on-surface">3. OTP &amp; QR Verified Pickup</h3>
                <p className="text-body-md text-on-surface-variant">
                  Every order and donation issues a single-use 6-digit OTP and QR code. Only
                  server-verified handovers update rescued meal impact metrics.
                </p>
              </div>
            </FadeContent>
          </div>
        </section>

        {/* 9. Two Clear Pathways */}
        <section className="py-12 bg-surface-container-low border-y border-outline-variant">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
            <SpotlightCard
              theme="light"
              spotlightColor="#F2B84B"
              intensity={0.25}
              className="!rounded-xl !p-gutter-xl bg-surface border border-outline-variant shadow-sm flex flex-col justify-between gap-gutter-md"
            >
              <div className="flex flex-col gap-3">
                <StatusBadge status="discounted" label="Pathway 1 • Consumer Marketplace" icon="local_offer" />
                <h3 className="font-headline text-headline-md text-on-surface">
                  Buy Discounted Surplus Food
                </h3>
                <p className="text-body-md text-on-surface-variant">
                  Save 40–65% on freshly prepared meals, bakery assortments, and Surprise Food Boxes
                  across local cities before kitchen pickup windows close.
                </p>
              </div>
              <Link
                to="/explore?type=discounted"
                className="self-start inline-flex items-center gap-2 px-5 py-2.5 rounded bg-primary text-on-primary font-label text-label-md hover:bg-primary-forest transition-colors"
              >
                <span>Browse Discounted Meals</span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
              </Link>
            </SpotlightCard>

            <SpotlightCard
              theme="light"
              spotlightColor="#16865A"
              intensity={0.25}
              className="!rounded-xl !p-gutter-xl bg-surface border border-outline-variant shadow-sm flex flex-col justify-between gap-gutter-md"
            >
              <div className="flex flex-col gap-3">
                <StatusBadge status="donation" label="Pathway 2 • Verified NGO Channel" icon="volunteer_activism" />
                <h3 className="font-headline text-headline-md text-on-surface">
                  Receive Free Food Donations (₹0)
                </h3>
                <p className="text-body-md text-on-surface-variant">
                  Admin-verified NGOs, orphanages, and community shelters discover ₹0 bulk surplus
                  donations, request exact portions, and track live handover via QR/OTP.
                </p>
              </div>
              <Link
                to={user?.role === 'ngo' ? '/ngo/find-food' : '/donations'}
                className="self-start inline-flex items-center gap-2 px-5 py-2.5 rounded bg-primary-forest text-warm-ivory font-label text-label-md hover:bg-primary transition-colors"
              >
                <span>Explore Free Donations</span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
              </Link>
            </SpotlightCard>
          </div>
        </section>

        {/* Live Discounted & Free Donations Marketplace Preview */}
        <section className="py-section">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg flex flex-col gap-12">
            <div>
              <div className="flex flex-wrap items-end justify-between gap-gutter-md mb-6">
                <div>
                  <StatusBadge status="discounted" label="Live Discounted Deals" />
                  <h2 className="font-headline text-headline-md text-on-surface mt-2">
                    Fresh Surplus Meals Available Now
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <LocationSelectorBar compact />
                  <Link to="/explore" className="font-label text-label-md text-primary hover:underline inline-flex items-center gap-1">
                    <span>See all deals</span>
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
                  </Link>
                </div>
              </div>

              <ErrorBanner message={apiError} onRetry={loadPreview} />

              {loading ? (
                <CardSkeleton count={3} />
              ) : discounted.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
                  {discounted.map((item) => (
                    <FoodCard key={item._id} listing={item} userCoords={currentCoords} />
                  ))}
                </div>
              ) : (
                <div className="bg-surface border border-outline-variant rounded-lg p-gutter-lg text-center text-body-md text-on-surface-variant">
                  No discounted listings active right now. Check back soon or explore free donations.
                </div>
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-end justify-between gap-gutter-md mb-6">
                <div>
                  <StatusBadge status="donation" label="Zero-Cost Community Rescue" />
                  <h2 className="font-headline text-headline-md text-on-surface mt-2">
                    Free Food Donations for Verified NGOs
                  </h2>
                </div>
                <Link
                  to={user?.role === 'ngo' ? '/ngo/find-food' : '/donations'}
                  className="font-label text-label-md text-primary hover:underline inline-flex items-center gap-1"
                >
                  <span>Browse all free donations</span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
                </Link>
              </div>

              {loading ? (
                <CardSkeleton count={3} />
              ) : donations.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
                  {donations.map((d) => (
                    <FoodCard
                      key={d._id}
                      listing={d}
                      userCoords={currentCoords}
                      actionLabel={user?.role === 'ngo' ? 'Request Donation' : 'View Donation'}
                      to={user?.role === 'ngo' ? `/ngo/donations/${d._id}` : `/food/${d._id}`}
                    />
                  ))}
                </div>
              ) : (
                <div className="bg-surface border border-outline-variant rounded-lg p-gutter-lg text-center text-body-md text-on-surface-variant">
                  Verified NGOs and orphanages can browse and request free donations once published.
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 10-12. Platform Benefits + Restaurant & NGO Onboarding */}
        <section className="py-section bg-surface border-y border-outline-variant">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg flex flex-col gap-12">
            <div>
              <h2 className="font-headline text-headline-md text-on-surface mb-6">
                Built for Real Kitchen Operations &amp; Community Impact
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                {[
                  { icon: 'bolt', title: 'Atomic Stock Safety', desc: 'Prevents overselling and double NGO booking with MongoDB conditional atomic allocation.' },
                  { icon: 'schedule', title: 'Auto-Expiry Guard', desc: 'Past-deadline listings and uncollected reservations automatically close so expired food is never sold.' },
                  { icon: 'translate', title: 'Multilingual AI Tools', desc: 'Voice-to-listing in English, Telugu, and Hindi plus cached meal translation.' },
                  { icon: 'groups', title: 'Group Orders & Waitlists', desc: 'Community group buying and automatic waitlist offers when reserved orders cancel.' },
                ].map((f) => (
                  <div key={f.title} className="p-gutter-md rounded-lg bg-surface-container-low border border-outline-variant flex flex-col gap-2">
                    <span className="material-symbols-outlined text-primary text-[24px]" aria-hidden="true">
                      {f.icon}
                    </span>
                    <h3 className="font-headline text-title-md text-on-surface">{f.title}</h3>
                    <p className="text-body-sm text-on-surface-variant">{f.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
              <div className="p-gutter-xl rounded-xl bg-primary-forest text-warm-ivory flex flex-col justify-between gap-gutter-md">
                <div className="flex flex-col gap-2">
                  <span className="font-label text-label-sm uppercase tracking-wider text-electric-lime">
                    For Restaurants, Bakeries &amp; Hotels
                  </span>
                  <h3 className="font-headline text-headline-md">
                    Turn Closing-Time Surplus Into Recovered Revenue &amp; Goodwill
                  </h3>
                  <p className="text-body-md text-muted-sage">
                    List unsold meals in under 60 seconds using photo suggestions or voice input, track
                    audit history, manage pickup slots, and verify every handover by OTP.
                  </p>
                </div>
                <Link
                  to="/register?role=restaurant"
                  className="self-start px-5 py-2.5 rounded bg-electric-lime text-primary-forest font-label text-label-md hover:brightness-95"
                >
                  Onboard Your Kitchen
                </Link>
              </div>

              <div className="p-gutter-xl rounded-xl bg-muted-sage text-primary-forest border border-primary/20 flex flex-col justify-between gap-gutter-md">
                <div className="flex flex-col gap-2">
                  <span className="font-label text-label-sm uppercase tracking-wider text-primary">
                    For NGOs, Orphanages &amp; Shelters
                  </span>
                  <h3 className="font-headline text-headline-md">
                    Coordinate Safe, Verified Zero-Cost Food Collections
                  </h3>
                  <p className="text-body-md text-primary-forest/85">
                    Submit organization registration once for admin verification, request split quantities
                    for your beneficiaries, and share live en-route status with kitchens.
                  </p>
                </div>
                <Link
                  to="/register?role=ngo"
                  className="self-start px-5 py-2.5 rounded bg-primary-forest text-warm-ivory font-label text-label-md hover:bg-primary"
                >
                  Register Your NGO
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 13. AI Assistant Introduction (ReactBits StarBorder) + 14. Trust & Transparency */}
        <section id="trust-safety" className="py-section">
          <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
            <div className="lg:col-span-6 flex">
              <StarBorder
                as="div"
                theme="light"
                color="#16865A"
                trailColor="#B8F36B"
                backgroundColor="#123B2A"
                textColor="#F7F8F2"
                radius={16}
                thickness={1.5}
                duration={5}
                className="!flex !flex-col !items-start !justify-between !w-full !p-gutter-xl !text-left"
              >
                <div className="flex flex-col gap-3">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-electric-lime font-label text-label-sm self-start">
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">smart_toy</span>
                    RAG-Grounded Food Safety Advisor
                  </span>
                  <h2 className="font-headline text-headline-md text-warm-ivory">
                    Document-Grounded Guidance With Genuine Source Citations
                  </h2>
                  <p className="text-body-md text-muted-sage">
                    Ask SurplusGuard AI about FSSAI storage temperatures, allergen disclosures, or
                    donation collection protocols. Responses retrieve indexed policy chunks with
                    citations—and openly state when the knowledge base lacks evidence.
                  </p>
                </div>
                <Link
                  to="/food-safety-advisor"
                  className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded bg-electric-lime text-primary-forest font-label text-label-md hover:brightness-95"
                >
                  <span>Open Food Safety Advisor</span>
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
                </Link>
              </StarBorder>
            </div>

            <div className="lg:col-span-6 bg-surface border border-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col justify-between gap-4">
              <div>
                <span className="font-label text-label-sm uppercase tracking-wider text-primary">
                  Trust &amp; Timestamp Transparency
                </span>
                <h2 className="font-headline text-headline-md text-on-surface mt-1">
                  Honest Disclosures, Server Timestamps &amp; Moderation
                </h2>
              </div>
              <ul className="flex flex-col gap-3 text-body-sm text-on-surface-variant">
                <li className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-primary text-[20px] shrink-0" aria-hidden="true">history</span>
                  <span>
                    <strong className="text-on-surface">Separated Timestamps:</strong> Self-reported{' '}
                    <code className="text-primary-forest">preparedAt</code> is stored separately from
                    immutable server-recorded <code className="text-primary-forest">listedAt</code>,{' '}
                    <code className="text-primary-forest">orderedAt</code>, and{' '}
                    <code className="text-primary-forest">pickedUpAt</code> timestamps.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-primary text-[20px] shrink-0" aria-hidden="true">fact_check</span>
                  <span>
                    <strong className="text-on-surface">No Fake AI Certifications:</strong> AI vision
                    populates editable drafts only; restaurants must confirm allergens, preparation
                    time, and safety declarations before publishing.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="material-symbols-outlined text-primary text-[20px] shrink-0" aria-hidden="true">gavel</span>
                  <span>
                    <strong className="text-on-surface">Safety Reports &amp; Suspension:</strong> Customers
                    and NGOs can report quality issues with photo evidence; admins can suspend listings
                    pending investigation and track restaurant violations.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* 15. Frequently Asked Questions */}
        <section id="faq" className="py-section bg-surface-container-low border-t border-outline-variant">
          <div className="max-w-4xl mx-auto px-gutter-md lg:px-gutter-lg flex flex-col gap-6">
            <div className="text-center">
              <span className="font-label text-label-sm uppercase tracking-wider text-primary">
                Questions &amp; Governance
              </span>
              <h2 className="font-headline text-headline-md text-on-surface mt-1">
                Frequently Asked Questions
              </h2>
            </div>
            <Accordion items={FAQ_ITEMS} />
          </div>
        </section>
      </main>

      {/* 16. Footer */}
      <footer className="bg-primary-forest text-warm-ivory border-t border-primary-forest py-10">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-body-sm">
          <div className="flex flex-col gap-2">
            <span className="font-headline text-title-lg text-warm-ivory">SurplusGuard AI</span>
            <p className="text-muted-sage">Prevent Food Waste Before It Becomes Waste.</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-electric-lime mb-1">Marketplace</span>
            <Link to="/explore" className="text-muted-sage hover:text-warm-ivory">Explore Surplus Food</Link>
            <Link to="/donations" className="text-muted-sage hover:text-warm-ivory">Free NGO Donations</Link>
            <Link to="/food-safety-advisor" className="text-muted-sage hover:text-warm-ivory">Food Safety Advisor</Link>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-electric-lime mb-1">Get Started</span>
            <Link to="/register?role=customer" className="text-muted-sage hover:text-warm-ivory">Customer Sign Up</Link>
            <Link to="/register?role=restaurant" className="text-muted-sage hover:text-warm-ivory">Partner Kitchen Onboarding</Link>
            <Link to="/register?role=ngo" className="text-muted-sage hover:text-warm-ivory">NGO Verification Portal</Link>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-label-md text-electric-lime mb-1">Trust &amp; Contact</span>
            <a href="#trust-safety" className="text-muted-sage hover:text-warm-ivory">Timestamp &amp; Safety Policy</a>
            <a href="#faq" className="text-muted-sage hover:text-warm-ivory">Platform Guidelines</a>
            <span className="text-muted-sage/80">support@surplusguard.local</span>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg mt-8 pt-6 border-t border-white/15 flex flex-wrap justify-between gap-2 text-body-sm text-muted-sage/80">
          <span>© {new Date().getFullYear()} SurplusGuard AI. Buy for Less. Donate for Free. Waste Nothing.</span>
          <span>FSSAI Reference-Aligned Redistribution Platform</span>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
