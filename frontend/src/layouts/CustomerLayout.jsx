import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import NotificationBell from '../components/NotificationBell';
import LanguageSelector from '../components/LanguageSelector';
import { VIJAYAWADA_LOCATIONS, getInitials } from '../utils/formatters';

export const CustomerLayout = ({
  children,
  selectedLocationIdx = 0,
  onLocationChange,
  searchQuery = '',
  onSearchSubmit,
}) => {
  const { user, isAuthenticated } = useAuth();
  const { itemCount } = useCart();
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const navigate = useNavigate();

  const handleSearch = (e) => {
    e.preventDefault();
    if (onSearchSubmit) {
      onSearchSubmit(localSearch);
    } else {
      navigate(`/explore?search=${encodeURIComponent(localSearch.trim())}`);
    }
  };

  return (
    <div className="bg-background text-on-background font-body min-h-screen flex flex-col pb-20 lg:pb-0">
      {/* Stitch Customer Header */}
      <header className="sticky top-0 z-30 bg-surface border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg h-16 flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <Link
              to={isAuthenticated && user?.role === 'customer' ? '/customer/dashboard' : '/'}
              className="flex items-center gap-gutter-sm shrink-0"
            >
              <span className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  eco
                </span>
              </span>
              <span className="font-headline text-title-lg text-on-surface hidden sm:inline">
                SurplusGuard
              </span>
            </Link>

            {onLocationChange && (
              <div className="hidden md:flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded bg-surface-container-low border border-outline-variant text-body-sm text-on-surface">
                <span className="material-symbols-outlined text-primary text-title-md" aria-hidden="true">
                  location_on
                </span>
                <select
                  aria-label="Select location"
                  value={selectedLocationIdx}
                  onChange={(e) => onLocationChange(Number(e.target.value))}
                  className="bg-transparent border-0 p-0 pr-6 text-body-sm font-medium text-on-surface focus:ring-0"
                >
                  {VIJAYAWADA_LOCATIONS.map((loc, idx) => (
                    <option key={loc.label} value={idx}>
                      {loc.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <form onSubmit={handleSearch} className="flex-1 max-w-md hidden sm:block">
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
                className="w-full rounded-full border border-outline-variant bg-background pl-10 pr-gutter-md py-2 text-body-sm text-on-surface placeholder:text-secondary-text focus:border-primary focus:ring-primary"
              />
            </div>
          </form>

          <div className="flex items-center gap-gutter-sm">
            <NavLink
              to="/explore"
              className={({ isActive }) =>
                `hidden lg:inline-flex px-gutter-sm py-1.5 font-label text-label-lg ${
                  isActive ? 'text-primary' : 'text-on-surface-variant hover:text-primary'
                }`
              }
            >
              Explore
            </NavLink>
            <NavLink
              to="/food-safety-advisor"
              className={({ isActive }) =>
                `hidden lg:inline-flex px-gutter-sm py-1.5 font-label text-label-lg ${
                  isActive ? 'text-primary' : 'text-on-surface-variant hover:text-primary'
                }`
              }
            >
              Safety Advisor
            </NavLink>
            {isAuthenticated && user?.role === 'customer' && (
              <>
                <NavLink
                  to="/customer/group-orders"
                  className={({ isActive }) =>
                    `hidden lg:inline-flex px-gutter-sm py-1.5 font-label text-label-lg ${
                      isActive ? 'text-primary' : 'text-on-surface-variant hover:text-primary'
                    }`
                  }
                >
                  Group Orders
                </NavLink>
                <NavLink
                  to="/customer/orders"
                  className={({ isActive }) =>
                    `hidden lg:inline-flex px-gutter-sm py-1.5 font-label text-label-lg ${
                      isActive ? 'text-primary' : 'text-on-surface-variant hover:text-primary'
                    }`
                  }
                >
                  My Orders
                </NavLink>
              </>
            )}
            <div className="hidden md:block">
              <LanguageSelector compact />
            </div>

            <Link
              to="/cart"
              aria-label="Shopping Cart"
              className="relative w-10 h-10 rounded-full border border-outline-variant bg-surface flex items-center justify-center text-on-surface hover:bg-surface-container"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                shopping_bag
              </span>
              {itemCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-primary text-on-primary text-label-sm flex items-center justify-center tabular-nums">
                  {itemCount}
                </span>
              )}
            </Link>

            {isAuthenticated ? (
              <>
                <NotificationBell />
                <Link
                  to="/customer/profile"
                  aria-label="Customer Profile"
                  className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container font-label text-label-md flex items-center justify-center"
                >
                  {getInitials(user?.name)}
                </Link>
              </>
            ) : (
              <Link
                to="/login"
                className="px-gutter-md py-2 rounded bg-primary text-on-primary font-label text-label-md hover:bg-on-primary-container"
              >
                Login
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      {/* Mobile Customer Bottom Navigation */}
      <nav
        aria-label="Mobile customer navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-outline-variant h-16 grid grid-cols-5"
      >
        <NavLink
          to={isAuthenticated && user?.role === 'customer' ? '/customer/dashboard' : '/'}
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
          to="/customer/orders"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center ${
              isActive ? 'text-primary' : 'text-on-surface-variant'
            }`
          }
        >
          <span className="material-symbols-outlined text-title-lg">receipt_long</span>
          <span className="text-label-sm font-label">Orders</span>
        </NavLink>
        <NavLink
          to={isAuthenticated ? '/customer/profile' : '/login'}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center ${
              isActive ? 'text-primary' : 'text-on-surface-variant'
            }`
          }
        >
          <span className="material-symbols-outlined text-title-lg">person</span>
          <span className="text-label-sm font-label">{isAuthenticated ? 'Profile' : 'Login'}</span>
        </NavLink>
      </nav>
    </div>
  );
};

export default CustomerLayout;
