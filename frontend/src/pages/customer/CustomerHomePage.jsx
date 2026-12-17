import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import CustomerLayout from '../../layouts/CustomerLayout';
import FoodCard from '../../components/FoodCard';
import LoadingSpinner from '../../components/LoadingSpinner';
import ErrorBanner from '../../components/ErrorBanner';
import EmptyState from '../../components/EmptyState';
import authService from '../../services/authService';
import foodService from '../../services/foodService';
import restaurantService from '../../services/restaurantService';
import aiService from '../../services/aiService';
import { useToast } from '../../context/ToastContext';
import { useLocationContext } from '../../context/LocationContext';
import { extractErrorMessage } from '../../services/api';
import { formatCurrency } from '../../utils/formatters';

const CATEGORIES = [
  { label: 'All Meals', value: '' },
  { label: 'Meals', value: 'meals' },
  { label: 'Biryani', value: 'biryani' },
  { label: 'Breakfast', value: 'breakfast' },
  { label: 'Bakery', value: 'bakery' },
  { label: 'Snacks', value: 'snacks' },
  { label: 'Desserts', value: 'desserts' },
  { label: 'Beverages', value: 'beverages' },
];

export const CustomerHomePage = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { location, currentCoords, isFilteredByLocation } = useLocationContext();
  const [selectedCategory, setSelectedCategory] = useState('');
  const [stats, setStats] = useState({ activeOrders: 0, completedPurchases: 0, moneySaved: 0 });
  const [nearbyListings, setNearbyListings] = useState([]);
  const [usingGlobalFallback, setUsingGlobalFallback] = useState(false);
  const [bestDeals, setBestDeals] = useState([]);
  const [donations, setDonations] = useState([]);
  const [mysteryBoxes, setMysteryBoxes] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [prefDiet, setPrefDiet] = useState('all');
  const [prefBudget, setPrefBudget] = useState('');
  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadHomeData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const hasCoords = Array.isArray(currentCoords) && currentCoords.length === 2;
      const nearbyCall =
        isFilteredByLocation && hasCoords
          ? foodService.getNearby({
              lng: currentCoords[0],
              lat: currentCoords[1],
              maxDistanceKm: 15,
              listingType: 'discounted',
              ...(selectedCategory ? { category: selectedCategory } : {}),
              limit: 6,
            })
          : foodService.getDiscounted({
              ...(selectedCategory ? { category: selectedCategory } : {}),
              limit: 6,
            });

      const [dashRes, nearbyRes, dealsRes, donRes, boxRes, recRes, restRes] = await Promise.allSettled([
        authService.getUserDashboard(),
        nearbyCall,
        foodService.getDiscounted({
          sort: 'lowest_price',
          ...(selectedCategory ? { category: selectedCategory } : {}),
          limit: 3,
        }),
        foodService.getDonations({
          ...(selectedCategory ? { category: selectedCategory } : {}),
          limit: 3,
        }),
        foodService.getDiscounted({ isMysteryBox: 'true', limit: 3 }),
        aiService.getRecommendations({
          ...(hasCoords ? { lng: currentCoords[0], lat: currentCoords[1] } : {}),
          ...(prefDiet !== 'all' ? { dietaryPreference: prefDiet } : {}),
          ...(prefBudget ? { maxBudget: prefBudget } : {}),
          limit: 3,
        }),
        restaurantService.getAll({ limit: 4 }),
      ]);

      if (dashRes.status === 'fulfilled') {
        setStats(dashRes.value.data || { activeOrders: 0, completedPurchases: 0, moneySaved: 0 });
      }

      let primaryList =
        nearbyRes.status === 'fulfilled' ? nearbyRes.value.data?.listings || [] : [];
      let usedFallback = false;

      // If live/selected location has no listings within 15km, fall back to available deals
      if (isFilteredByLocation && primaryList.length === 0) {
        const globalRes = await foodService.getDiscounted({
          ...(selectedCategory ? { category: selectedCategory } : {}),
          limit: 6,
        });
        primaryList = globalRes.data?.listings || [];
        usedFallback = primaryList.length > 0;
      }

      setNearbyListings(primaryList);
      setUsingGlobalFallback(usedFallback);
      setBestDeals(dealsRes.status === 'fulfilled' ? dealsRes.value.data?.listings || [] : []);
      setDonations(donRes.status === 'fulfilled' ? donRes.value.data?.listings || [] : []);
      setMysteryBoxes(boxRes.status === 'fulfilled' ? boxRes.value.data?.listings || [] : []);
      setRecommendations(
        recRes.status === 'fulfilled' ? recRes.value.data?.recommendations || [] : []
      );
      setRestaurants(
        restRes.status === 'fulfilled' ? restRes.value.data?.restaurants || [] : []
      );

      if (
        nearbyRes.status === 'rejected' &&
        dealsRes.status === 'rejected' &&
        restRes.status === 'rejected'
      ) {
        setError(extractErrorMessage(nearbyRes.reason, 'Failed to load marketplace listings.'));
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load your marketplace home.'));
    } finally {
      setLoading(false);
    }
  }, [currentCoords, isFilteredByLocation, selectedCategory, prefDiet, prefBudget]);

  const handleSavePrefs = async () => {
    try {
      await aiService.updatePreferences({
        dietaryPreference: prefDiet,
        maxBudget: prefBudget || null,
      });
      showToast('Food recommendation preferences saved!', 'success');
      loadHomeData();
    } catch (err) {
      showToast(extractErrorMessage(err, 'Could not save preferences.'), 'error');
    }
  };

  useEffect(() => {
    loadHomeData();
  }, [loadHomeData]);

  return (
    <CustomerLayout
      onSearchSubmit={(q) => navigate(`/explore?search=${encodeURIComponent(q)}`)}
    >
      <div className="max-w-7xl w-full mx-auto px-gutter-md lg:px-gutter-lg py-gutter-lg flex flex-col gap-gutter-xl">
        {/* Hero Banner + Live Customer Savings KPIs */}
        <section className="bg-surface border border-outline-variant rounded-xl p-gutter-lg lg:p-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-center">
          <div className="lg:col-span-7 flex flex-col gap-gutter-md">
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface text-balance">
              Delicious food. Amazing prices. Less waste.
            </h1>
            <p className="text-body-md text-on-surface-variant max-w-prose">
              Fresh surplus meals from verified partner kitchens at discounted prices, ready for
              pickup before closing.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-xs">
              <Link
                to="/explore"
                className="bg-discount-highlight border border-accent rounded-lg p-gutter-md flex items-center gap-gutter-md hover:shadow-sm transition-shadow"
              >
                <span className="w-11 h-11 rounded-md bg-accent text-on-accent flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    local_offer
                  </span>
                </span>
                <div>
                  <span className="font-headline text-title-md text-on-discount-highlight block">
                    Discounted Food
                  </span>
                  <span className="text-body-sm text-on-discount-highlight">
                    Browse surplus meals at 40–60% off
                  </span>
                </div>
              </Link>
              <Link
                to="/customer/orders"
                className="bg-donation-highlight border border-primary rounded-lg p-gutter-md flex items-center gap-gutter-md hover:shadow-sm transition-shadow"
              >
                <span className="w-11 h-11 rounded-md bg-primary text-on-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined" aria-hidden="true">
                    receipt_long
                  </span>
                </span>
                <div>
                  <span className="font-headline text-title-md text-on-donation-highlight block">
                    Track My Orders
                  </span>
                  <span className="text-body-sm text-on-donation-highlight">
                    {stats.activeOrders} active pickup{stats.activeOrders === 1 ? '' : 's'}
                  </span>
                </div>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-3 lg:grid-cols-1 gap-gutter-sm">
            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-md">
              <span className="text-body-sm text-on-surface-variant">Active Orders</span>
              <p className="font-headline text-headline-md text-on-surface tabular-nums">
                {stats.activeOrders}
              </p>
            </div>
            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-md">
              <span className="text-body-sm text-on-surface-variant">Completed Purchases</span>
              <p className="font-headline text-headline-md text-on-surface tabular-nums">
                {stats.completedPurchases}
              </p>
            </div>
            <div className="bg-primary-container border border-outline-variant rounded-lg p-gutter-md">
              <span className="text-body-sm text-on-primary-container">Money Saved</span>
              <p className="font-headline text-headline-md text-primary tabular-nums">
                {formatCurrency(stats.moneySaved)}
              </p>
            </div>
          </div>
        </section>

        {/* Food Categories */}
        <section aria-label="Food Categories">
          <h2 className="font-headline text-headline-sm text-on-surface mb-gutter-md">
            Food Categories
          </h2>
          <div className="flex flex-wrap gap-gutter-sm">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.value;
              return (
                <button
                  key={cat.label}
                  type="button"
                  onClick={() => setSelectedCategory(cat.value)}
                  className={`px-gutter-md py-2 rounded-full font-label text-label-md transition-colors ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface border border-outline-variant text-on-surface hover:border-primary'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </section>

        <ErrorBanner message={error} onRetry={loadHomeData} />

        {loading ? (
          <LoadingSpinner label="Finding fresh surplus meals near you..." />
        ) : (
          <>
            {/* Personalized Recommendations */}
            <section className="bg-surface border border-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Recommended For You
                  </h2>
                  <p className="text-body-sm text-on-surface-variant">
                    Ranked by dietary preference, budget, proximity, and active availability.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-gutter-xs">
                  <select
                    aria-label="Dietary preference"
                    value={prefDiet}
                    onChange={(e) => setPrefDiet(e.target.value)}
                    className="rounded border border-outline-variant px-2 py-1.5 text-body-sm"
                  >
                    <option value="all">All Food</option>
                    <option value="veg">Vegetarian Only</option>
                    <option value="non_veg">Non-Vegetarian</option>
                  </select>
                  <input
                    type="number"
                    min={10}
                    value={prefBudget}
                    onChange={(e) => setPrefBudget(e.target.value)}
                    placeholder="Max ₹"
                    className="w-24 rounded border border-outline-variant px-2 py-1.5 text-body-sm tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={handleSavePrefs}
                    className="px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm"
                  >
                    Save Prefs
                  </button>
                </div>
              </div>

              {recommendations.length === 0 ? (
                <p className="text-body-sm text-on-surface-variant">
                  No active surplus meals match your current budget or dietary preference filters.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                  {recommendations.map((rec) => (
                    <div key={rec.listing._id} className="flex flex-col gap-1">
                      <FoodCard listing={rec.listing} userCoords={currentCoords} />
                      <p className="text-label-sm text-primary px-1">{rec.explanation}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Surprise Food Boxes */}
            {mysteryBoxes.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-gutter-md">
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Surprise Food Boxes
                  </h2>
                  <span className="px-2.5 py-1 rounded-full bg-discount-highlight text-on-discount-highlight font-label text-label-sm">
                    Mystery Boxes • Allergens Disclosed
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
                  {mysteryBoxes.map((item) => (
                    <FoodCard key={item._id} listing={item} userCoords={currentCoords} />
                  ))}
                </div>
              </section>
            )}

            {/* Available Near You */}
            <section>
              <div className="flex items-center justify-between mb-gutter-md">
                <div>
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    {isFilteredByLocation && !usingGlobalFallback
                      ? `Available Near ${location.label}`
                      : 'Fresh Surplus Meals Available'}
                  </h2>
                  {usingGlobalFallback && (
                    <p className="text-body-sm text-on-surface-variant">
                      No kitchens within 15 km of {location.label}; showing active SurplusGuard listings.
                    </p>
                  )}
                </div>
                <Link to="/explore" className="font-label text-label-md text-primary hover:underline">
                  See all
                </Link>
              </div>
              {nearbyListings.length === 0 ? (
                <EmptyState
                  icon="restaurant"
                  title="No nearby surplus meals in this category"
                  description="Try clearing the category filter or expanding your search in Explore Food."
                  actionLabel="Explore All Food"
                  actionTo="/explore"
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
                  {nearbyListings.map((item) => (
                    <FoodCard key={item._id} listing={item} userCoords={currentCoords} />
                  ))}
                </div>
              )}
            </section>

            {/* Lowest Price & Best Discounts */}
            {bestDeals.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-gutter-md">
                  <h2 className="font-headline text-headline-sm text-on-surface">
                    Best Discounts &amp; Value Picks
                  </h2>
                  <span className="px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                    Lowest Price First
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
                  {bestDeals.map((item) => (
                    <FoodCard key={item._id} listing={item} userCoords={currentCoords} />
                  ))}
                </div>
              </section>
            )}

            {/* Community Free Donations */}
            {donations.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-gutter-md">
                  <div>
                    <h2 className="font-headline text-headline-sm text-on-surface">
                      Community Free Donations (₹0)
                    </h2>
                    <p className="text-body-sm text-on-surface-variant">
                      Free surplus meals donated by kitchens for verified NGOs and shelters.
                    </p>
                  </div>
                  <Link to="/donations" className="font-label text-label-md text-primary hover:underline">
                    View all donations
                  </Link>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
                  {donations.map((item) => (
                    <FoodCard
                      key={item._id}
                      listing={item}
                      userCoords={currentCoords}
                      actionLabel="View Donation"
                      to={`/food/${item._id}`}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Verified Partner Restaurants */}
            {restaurants.length > 0 && (
              <section>
                <h2 className="font-headline text-headline-sm text-on-surface mb-gutter-md">
                  Verified Partner Kitchens
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                  {restaurants.map((rest) => (
                    <article
                      key={rest._id}
                      className="bg-surface border border-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm capitalize">
                          {rest.restaurantType}
                        </span>
                        <span className="text-body-sm font-medium text-on-surface">
                          ★ {rest.rating || 'New'}
                        </span>
                      </div>
                      <h3 className="font-headline text-title-md text-on-surface">
                        {rest.restaurantName}
                      </h3>
                      <p className="text-body-sm text-on-surface-variant">{rest.address}</p>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </CustomerLayout>
  );
};

export default CustomerHomePage;
