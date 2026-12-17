import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import NotificationBell from '../components/NotificationBell';
import LanguageSelector from '../components/LanguageSelector';
import LocationSelectorBar from '../components/LocationSelectorBar';
import { Drawer } from '../components/ui';
import { getInitials } from '../utils/formatters';

export const CustomerLayout = ({
  children,
  showLocationSelector = true,
  searchQuery = '',
  onSearchSubmit,
}) => {
  const { user, isAuthenticated, logout } = useAuth();
  const { itemCount } = useCart();
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    setLocalSearch(searchQuery);
  }, [searchQuery]);

  useEffect(() => {
    const onOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setProfileMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    if (onSearchSubmit) {
      onSearchSubmit(localSearch);
    } else {
      navigate(`/explore?search=${encodeURIComponent(localSearch.trim())}`);
    }
  };

  const handleSignOut = async () => {
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    await logout();
    navigate('/login');
  };

  const navLinkCls = ({ isActive }) =>
    `inline-flex items-center px-3 py-1.5 rounded-full font-label text-label-md whitespace-nowrap transition-colors ${
      isActive
        ? 'bg-primary-container/80 text-primary-forest font-semibold'
        : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-low'
    }`;

  const homeTarget =
    isAuthenticated && user?.role === 'customer'
      ? '/customer/dashboard'
      : isAuthenticated && user?.role === 'restaurant'
        ? '/restaurant/dashboard'
        : isAuthenticated && user?.role === 'ngo'
          ? '/ngo/dashboard'
          : isAuthenticated && user?.role === 'admin'
            ? '/admin/dashboard'
            : '/';

  const profileTarget =
    user?.role === 'restaurant'
      ? '/restaurant/profile'
      : user?.role === 'ngo'
        ? '/ngo/profile'
        : user?.role === 'admin'
          ? '/admin/dashboard'
          : '/customer/profile';

  return (
    <div className="bg-background text-on-background font-body min-h-screen flex flex-col pb-20 lg:pb-0">
      <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg h-16 flex items-center justify-between gap-gutter-sm">
          {/* Left: Brand + Location */}
          <div className="flex items-center gap-gutter-sm min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-10 h-10 rounded-lg border border-outline-variant flex items-center justify-center text-on-surface hover:bg-surface-container-low"
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                menu
              </span>
            </button>

            <Link to={homeTarget} className="flex items-center gap-2 shrink-0">
              <span className="w-9 h-9 rounded-lg bg-primary-forest text-electric-lime flex items-center justify-center shadow-sm">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  eco
                </span>
              </span>
              <span className="font-headline text-title-lg text-on-surface tracking-tight hidden sm:inline">
                SurplusGuard
              </span>
            </Link>

            {showLocationSelector && (
              <div className="hidden xl:block">
                <LocationSelectorBar compact />
              </div>
            )}
          </div>

          {/* Center: Compact Search Bar */}
          <form onSubmit={handleSearch} className="flex-1 max-w-sm hidden md:block">
            <div className="relative flex items-center">
              <span
                className="material-symbols-outlined absolute left-3 text-on-surface-variant text-title-md pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Search veg thali, biryani, bakery..."
                aria-label="Search surplus food"
                className="w-full rounded-full border border-outline-variant bg-background pl-10 pr-4 py-1.5 text-body-sm text-on-surface placeholder:text-secondary-text focus:border-primary focus:ring-primary"
              />
            </div>
          </form>

          {/* Right: Desktop Nav Links + Utilities */}
          <div className="flex items-center gap-1.5 shrink-0">
            <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
              <NavLink to="/explore" className={navLinkCls}>
                Explore
              </NavLink>
              <NavLink to="/donations" className={navLinkCls}>
                Donations
              </NavLink>
              <NavLink to="/food-safety-advisor" className={navLinkCls}>
                Safety Advisor
              </NavLink>
              {isAuthenticated && user?.role === 'customer' && (
                <>
                  <NavLink to="/customer/group-orders" className={navLinkCls}>
                    Group Orders
                  </NavLink>
                  <NavLink to="/customer/orders" className={navLinkCls}>
                    My Orders
                  </NavLink>
                </>
              )}
            </nav>

            <div className="hidden sm:block">
              <LanguageSelector compact />
            </div>

            <Link
              to="/cart"
              aria-label="Shopping Cart"
              className="relative w-10 h-10 rounded-full border border-outline-variant bg-surface flex items-center justify-center text-on-surface hover:bg-surface-container-low transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                shopping_bag
              </span>
              {itemCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-primary-forest text-electric-lime text-label-sm font-semibold flex items-center justify-center tabular-nums">
                  {itemCount}
                </span>
              )}
            </Link>

            {isAuthenticated ? (
              <>
                <NotificationBell />
                <div ref={profileRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setProfileMenuOpen((o) => !o)}
                    aria-expanded={profileMenuOpen}
                    aria-haspopup="menu"
                    aria-label="Account menu"
                    className="inline-flex items-center gap-1.5 h-10 pl-1.5 pr-2.5 rounded-full border border-outline-variant bg-surface hover:bg-surface-container-low transition-colors"
                  >
                    <span className="w-7 h-7 rounded-full bg-primary-forest text-electric-lime font-label text-label-sm flex items-center justify-center">
                      {getInitials(user?.name)}
                    </span>
                    <span className="material-symbols-outlined text-[18px] text-on-surface-variant" aria-hidden="true">
                      expand_more
                    </span>
                  </button>

                  {profileMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-2 w-56 bg-surface border border-outline-variant rounded-lg shadow-lg py-1.5 z-50"
                    >
                      <div className="px-3.5 py-2 border-b border-outline-variant">
                        <p className="font-label text-label-md text-on-surface truncate">
                          {user?.name}
                        </p>
                        <p className="text-body-sm text-on-surface-variant capitalize truncate">
                          {user?.role} account
                        </p>
                      </div>
                      <Link
                        role="menuitem"
                        to={profileTarget}
                        onClick={() => setProfileMenuOpen(false)}
                        className="flex items-center gap-2 px-3.5 py-2 text-body-sm text-on-surface hover:bg-surface-container-low"
                      >
                        <span className="material-symbols-outlined text-[18px]">person</span>
                        <span>Profile &amp; Security</span>
                      </Link>
                      {user?.role === 'customer' && (
                        <>
                          <Link
                            role="menuitem"
                            to="/customer/orders"
                            onClick={() => setProfileMenuOpen(false)}
                            className="flex items-center gap-2 px-3.5 py-2 text-body-sm text-on-surface hover:bg-surface-container-low"
                          >
                            <span className="material-symbols-outlined text-[18px]">receipt_long</span>
                            <span>My Orders</span>
                          </Link>
                          <Link
                            role="menuitem"
                            to="/customer/group-orders"
                            onClick={() => setProfileMenuOpen(false)}
                            className="flex items-center gap-2 px-3.5 py-2 text-body-sm text-on-surface hover:bg-surface-container-low"
                          >
                            <span className="material-symbols-outlined text-[18px]">groups</span>
                            <span>Group Orders</span>
                          </Link>
                        </>
                      )}
                      {user?.role !== 'customer' && (
                        <Link
                          role="menuitem"
                          to={homeTarget}
                          onClick={() => setProfileMenuOpen(false)}
                          className="flex items-center gap-2 px-3.5 py-2 text-body-sm text-on-surface hover:bg-surface-container-low"
                        >
                          <span className="material-symbols-outlined text-[18px]">dashboard</span>
                          <span>Open {user?.role?.toUpperCase()} Portal</span>
                        </Link>
                      )}
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleSignOut}
                        className="w-full flex items-center gap-2 px-3.5 py-2 text-body-sm text-error hover:bg-error-container/40 text-left border-t border-outline-variant mt-1 pt-2"
                      >
                        <span className="material-symbols-outlined text-[18px]">logout</span>
                        <span>Sign Out</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/login"
                  className="px-3.5 py-2 rounded-lg bg-primary-forest text-warm-ivory font-label text-label-md hover:bg-primary transition-colors"
                >
                  Login
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      <Drawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        title="SurplusGuard Menu"
        side="left"
      >
        <div className="flex flex-col gap-gutter-md">
          <form onSubmit={handleSearch} className="relative flex items-center">
            <span
              className="material-symbols-outlined absolute left-3 text-on-surface-variant text-title-md pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search surplus meals..."
              className="w-full rounded-lg border border-outline-variant bg-background pl-10 pr-3 py-2 text-body-sm"
            />
          </form>

          {showLocationSelector && (
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-on-surface-variant">Location</span>
              <LocationSelectorBar />
            </div>
          )}

          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-on-surface-variant">Language</span>
            <LanguageSelector />
          </div>

          <nav aria-label="Mobile drawer navigation" className="flex flex-col gap-1 border-t border-outline-variant pt-3">
            {[
              { to: '/explore', label: 'Explore Marketplace', icon: 'storefront' },
              { to: '/donations', label: 'Free Food Donations', icon: 'volunteer_activism' },
              { to: '/food-safety-advisor', label: 'AI Food Safety Advisor', icon: 'health_and_safety' },
              ...(isAuthenticated && user?.role === 'customer'
                ? [
                    { to: '/customer/group-orders', label: 'Group Orders', icon: 'groups' },
                    { to: '/customer/orders', label: 'My Orders', icon: 'receipt_long' },
                  ]
                : []),
              ...(isAuthenticated
                ? [{ to: profileTarget, label: 'Profile & Security', icon: 'person' }]
                : [
                    { to: '/login', label: 'Sign In', icon: 'login' },
                    { to: '/register', label: 'Create Account', icon: 'person_add' },
                  ]),
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-body-md text-on-surface hover:bg-surface-container-low"
              >
                <span className="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </Link>
            ))}
          </nav>

          {isAuthenticated && (
            <button
              type="button"
              onClick={handleSignOut}
              className="mt-2 flex items-center justify-center gap-2 py-2.5 rounded-lg border border-error text-error font-label text-label-md hover:bg-error-container/40"
            >
              <span className="material-symbols-outlined text-[18px]">logout</span>
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </Drawer>

      <main className="flex-1">{children}</main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-outline-variant h-16 grid grid-cols-5"
      >
        <NavLink
          to={homeTarget}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center ${
              isActive ? 'text-primary' : 'text-on-surface-variant'
            }`
          }
        >
          <span className="material-symbols-outlined text-title-lg">home</span>
          <span className="text-label-sm font-label">Home</span>
        </NavLink>
        <NavLink
          to="/explore"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center ${
              isActive ? 'text-primary' : 'text-on-surface-variant'
            }`
          }
        >
          <span className="material-symbols-outlined text-title-lg">search</span>
          <span className="text-label-sm font-label">Explore</span>
        </NavLink>
        <NavLink
          to="/donations"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center ${
              isActive ? 'text-primary' : 'text-on-surface-variant'
            }`
          }
        >
          <span className="material-symbols-outlined text-title-lg">volunteer_activism</span>
          <span className="text-label-sm font-label">Donations</span>
        </NavLink>
        <NavLink
          to="/cart"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center relative ${
              isActive ? 'text-primary' : 'text-on-surface-variant'
            }`
          }
        >
          <span className="material-symbols-outlined text-title-lg">shopping_bag</span>
          <span className="text-label-sm font-label">Cart{itemCount ? ` (${itemCount})` : ''}</span>
        </NavLink>
        <NavLink
          to={isAuthenticated && user?.role === 'customer' ? '/customer/orders' : '/food-safety-advisor'}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center ${
              isActive ? 'text-primary' : 'text-on-surface-variant'
            }`
          }
        >
          <span className="material-symbols-outlined text-title-lg">
            {isAuthenticated && user?.role === 'customer' ? 'receipt_long' : 'health_and_safety'}
          </span>
          <span className="text-label-sm font-label">
            {isAuthenticated && user?.role === 'customer' ? 'Orders' : 'Safety'}
          </span>
        </NavLink>
      </nav>
    </div>
  );
};

export default CustomerLayout;
