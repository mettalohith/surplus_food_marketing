import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import NotificationBell from '../components/NotificationBell';
import LanguageSelector from '../components/LanguageSelector';

const PORTAL_MENUS = {
  restaurant: {
    subtitle: 'Restaurant Portal',
    links: [
      { to: '/restaurant/dashboard', icon: 'dashboard', label: 'Dashboard' },
      { to: '/restaurant/add-listing', icon: 'add_circle', label: 'Add Food Listing' },
      { to: '/restaurant/listings', icon: 'inventory_2', label: 'Manage Listings' },
      { to: '/restaurant/orders', icon: 'receipt_long', label: 'Customer Orders' },
      { to: '/restaurant/donations', icon: 'volunteer_activism', label: 'Donation Requests' },
      { to: '/restaurant/profile', icon: 'storefront', label: 'Restaurant Profile' },
      { to: '/food-safety-advisor', icon: 'health_and_safety', label: 'Food Safety Advisor' },
    ],
  },
  ngo: {
    subtitle: 'NGO & Shelter Portal',
    links: [
      { to: '/ngo/dashboard', icon: 'dashboard', label: 'Dashboard' },
      { to: '/ngo/find-food', icon: 'volunteer_activism', label: 'Available Free Food' },
      { to: '/ngo/requests', icon: 'pending_actions', label: 'My Donation Requests' },
      { to: '/ngo/approved', icon: 'task_alt', label: 'Approved Donations' },
      { to: '/ngo/schedule', icon: 'schedule', label: 'Pickup Schedule' },
      { to: '/ngo/history', icon: 'history', label: 'Donation History' },
      { to: '/ngo/profile', icon: 'corporate_fare', label: 'NGO Profile' },
      { to: '/food-safety-advisor', icon: 'health_and_safety', label: 'Food Safety Advisor' },
    ],
  },
  admin: {
    subtitle: 'Admin Console',
    links: [
      { to: '/admin/dashboard', icon: 'dashboard', label: 'Dashboard Overview' },
      { to: '/admin/restaurants', icon: 'storefront', label: 'Restaurant Management' },
      { to: '/admin/ngos', icon: 'volunteer_activism', label: 'NGO Management' },
      { to: '/admin/customers', icon: 'group', label: 'Customer Management' },
      { to: '/admin/listings', icon: 'inventory_2', label: 'Food Listings' },
      { to: '/admin/orders', icon: 'shopping_bag', label: 'Customer Orders' },
      { to: '/admin/donations', icon: 'local_shipping', label: 'Donation Management' },
      { to: '/admin/complaints', icon: 'report_problem', label: 'Reports & Complaints' },
      { to: '/admin/analytics', icon: 'bar_chart', label: 'Analytics' },
      { to: '/admin/demo-data', icon: 'database', label: 'Demo Data Management' },
      { to: '/admin/settings', icon: 'settings', label: 'System Settings' },
      { to: '/admin/verifications', icon: 'verified_user', label: 'Verification Queue' },
      { to: '/admin/knowledge-base', icon: 'menu_book', label: 'RAG Knowledge Base' },
    ],
  },
};

export const PortalLayout = ({ portalType, title, headerRight, children }) => {
  const { user, restaurant, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const navigate = useNavigate();

  const config = PORTAL_MENUS[portalType] || PORTAL_MENUS.restaurant;

  const displayName =
    portalType === 'restaurant'
      ? restaurant?.restaurantName || user?.name
      : portalType === 'ngo'
      ? user?.ngoDetails?.organizationName || user?.name
      : user?.name || 'Platform Admin';

  const activeStatus =
    portalType === 'restaurant' ? restaurant?.verificationStatus : user?.verificationStatus;

  const isDemoAccount = Boolean(
    portalType === 'restaurant' ? restaurant?.isDemo || user?.isDemo : user?.isDemo
  );

  const verificationLabel =
    portalType === 'admin'
      ? 'Operations Lead'
      : activeStatus === 'verified'
      ? portalType === 'restaurant'
        ? 'Verified FSSAI'
        : 'Verified NGO'
      : activeStatus === 'demo_verified'
      ? 'DEMO • Enabled'
      : `Verification: ${activeStatus || 'pending'}${isDemoAccount ? ' (DEMO)' : ''}`;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const SidebarContent = () => (
    <>
      <div className="flex flex-col gap-gutter-lg">
        <Link to={`/${portalType}/dashboard`} className="flex items-center gap-gutter-sm px-gutter-sm">
          <span className="w-9 h-9 rounded bg-primary-forest text-electric-lime flex items-center justify-center shadow-sm">
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              eco
            </span>
          </span>
          <div>
            <span className="font-headline text-title-md text-on-surface block leading-none">
              SurplusGuard AI
            </span>
            <span className="text-label-sm text-primary font-label">{config.subtitle}</span>
          </div>
        </Link>

        <nav aria-label={`${portalType} navigation`} className="flex flex-col gap-1">
          {config.links.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setDrawerOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-gutter-sm px-gutter-sm py-2.5 rounded font-label text-label-md transition-colors ${
                  isActive
                    ? 'bg-primary-forest text-warm-ivory shadow-sm'
                    : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
                }`
              }
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                {item.icon}
              </span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="pt-gutter-md border-t border-outline-variant flex items-center justify-between gap-gutter-sm">
        <div className="min-w-0">
          <p className="font-title text-title-sm text-on-surface truncate">{displayName}</p>
          <p
            className={`text-body-sm ${
              verificationLabel.includes('pending') || verificationLabel.includes('rejected')
                ? 'text-warning'
                : 'text-primary'
            }`}
          >
            {verificationLabel}
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          aria-label="Sign out"
          title="Sign out"
          className="text-on-surface-variant hover:text-error p-1.5 rounded hover:bg-error-container/40"
        >
          <span className="material-symbols-outlined">logout</span>
        </button>
      </div>
    </>
  );

  return (
    <div className="bg-background text-on-background font-body min-h-screen flex flex-col lg:flex-row">
      {/* Desktop 256px Stitch Sidebar */}
      <aside className="hidden lg:flex lg:w-64 shrink-0 bg-surface border-r border-outline-variant min-h-screen flex-col justify-between p-gutter-md sticky top-0 h-screen overflow-y-auto">
        <SidebarContent />
      </aside>

      {/* Mobile Slide-over Drawer */}
      {drawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
          <aside className="relative z-10 w-64 bg-surface border-r border-outline-variant min-h-screen flex flex-col justify-between p-gutter-md">
            <SidebarContent />
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-surface border-b border-outline-variant h-16 px-gutter-md lg:px-gutter-lg flex items-center justify-between gap-gutter-md sticky top-0 z-30">
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Toggle menu"
              className="lg:hidden w-10 h-10 rounded border border-outline-variant flex items-center justify-center"
            >
              <span className="material-symbols-outlined">menu</span>
            </button>
            <h1 className="font-headline text-title-lg text-on-surface">{title}</h1>
          </div>

          <div className="flex items-center gap-gutter-sm">
            {headerRight}
            <div className="hidden sm:block">
              <LanguageSelector compact />
            </div>
            <NotificationBell />
          </div>
        </header>

        <main className="flex-1 p-gutter-md lg:p-gutter-lg max-w-7xl w-full mx-auto flex flex-col gap-gutter-lg">
          {children}
        </main>
      </div>
    </div>
  );
};

export default PortalLayout;
