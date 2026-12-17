import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { ToastProvider } from './context/ToastContext';
import { LanguageProvider } from './context/LanguageContext';
import { LocationProvider } from './context/LocationContext';
import ProtectedRoute from './components/ProtectedRoute';
import SurplusGuardAIChatbot from './components/SurplusGuardAIChatbot';

// Public & Auth Pages
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import FoodSafetyAdvisorPage from './pages/FoodSafetyAdvisorPage';

// Customer Pages
import CustomerHomePage from './pages/customer/CustomerHomePage';
import ExploreFoodPage from './pages/customer/ExploreFoodPage';
import FoodDetailsPage from './pages/customer/FoodDetailsPage';
import ShoppingCartPage from './pages/customer/ShoppingCartPage';
import CheckoutPage from './pages/customer/CheckoutPage';
import OrderConfirmationPage from './pages/customer/OrderConfirmationPage';
import MyOrdersPage from './pages/customer/MyOrdersPage';
import CustomerProfilePage from './pages/customer/CustomerProfilePage';
import GroupOrdersPage from './pages/customer/GroupOrdersPage';

// Restaurant Pages
import RestaurantDashboardPage from './pages/restaurant/RestaurantDashboardPage';
import AddFoodListingPage from './pages/restaurant/AddFoodListingPage';
import ManageListingsPage from './pages/restaurant/ManageListingsPage';
import RestaurantOrdersPage from './pages/restaurant/RestaurantOrdersPage';
import RestaurantDonationsPage from './pages/restaurant/RestaurantDonationsPage';
import RestaurantProfilePage from './pages/restaurant/RestaurantProfilePage';

// NGO Pages
import NgoDashboardPage from './pages/ngo/NgoDashboardPage';
import FindFreeFoodPage from './pages/ngo/FindFreeFoodPage';
import DonationDetailsPage from './pages/ngo/DonationDetailsPage';
import NgoRequestsPage from './pages/ngo/NgoRequestsPage';
import PickupConfirmationPage from './pages/ngo/PickupConfirmationPage';
import NgoProfilePage from './pages/ngo/NgoProfilePage';

// Admin Pages
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import VerificationManagementPage from './pages/admin/VerificationManagementPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import ListingManagementPage from './pages/admin/ListingManagementPage';
import AdminTransactionsPage from './pages/admin/AdminTransactionsPage';
import ComplaintManagementPage from './pages/admin/ComplaintManagementPage';
import PlatformAnalyticsPage from './pages/admin/PlatformAnalyticsPage';
import KnowledgeBasePage from './pages/admin/KnowledgeBasePage';

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <LanguageProvider>
          <LocationProvider>
            <AuthProvider>
            <CartProvider>
              <Routes>
                {/* Public Routes */}
                <Route path="/" element={<LandingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/explore" element={<ExploreFoodPage />} />
                <Route path="/food/:id" element={<FoodDetailsPage />} />
                <Route path="/cart" element={<ShoppingCartPage />} />
                <Route path="/food-safety-advisor" element={<FoodSafetyAdvisorPage />} />

              {/* Customer Protected Routes */}
              <Route
                path="/customer/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <CustomerHomePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/checkout"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <CheckoutPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/orders"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <MyOrdersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/customer/orders/confirmation/:id"
                element={
                  <ProtectedRoute allowedRoles={['customer']}>
                    <OrderConfirmationPage />
                  </ProtectedRoute>
                }
              />
                <Route
                  path="/customer/profile"
                  element={
                    <ProtectedRoute allowedRoles={['customer']}>
                      <CustomerProfilePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/customer/group-orders"
                  element={
                    <ProtectedRoute allowedRoles={['customer']}>
                      <GroupOrdersPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/group-orders/:groupCode"
                  element={
                    <ProtectedRoute allowedRoles={['customer']}>
                      <GroupOrdersPage />
                    </ProtectedRoute>
                  }
                />

              {/* Restaurant Protected Routes */}
              <Route
                path="/restaurant/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['restaurant']}>
                    <RestaurantDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/restaurant/add-listing"
                element={
                  <ProtectedRoute allowedRoles={['restaurant']}>
                    <AddFoodListingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/restaurant/listings"
                element={
                  <ProtectedRoute allowedRoles={['restaurant']}>
                    <ManageListingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/restaurant/orders"
                element={
                  <ProtectedRoute allowedRoles={['restaurant']}>
                    <RestaurantOrdersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/restaurant/donations"
                element={
                  <ProtectedRoute allowedRoles={['restaurant']}>
                    <RestaurantDonationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/restaurant/profile"
                element={
                  <ProtectedRoute allowedRoles={['restaurant']}>
                    <RestaurantProfilePage />
                  </ProtectedRoute>
                }
              />

              {/* NGO Protected Routes */}
              <Route
                path="/ngo/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['ngo']}>
                    <NgoDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/ngo/find-food"
                element={
                  <ProtectedRoute allowedRoles={['ngo']}>
                    <FindFreeFoodPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/ngo/donations/:id"
                element={
                  <ProtectedRoute allowedRoles={['ngo']}>
                    <DonationDetailsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/ngo/requests"
                element={
                  <ProtectedRoute allowedRoles={['ngo']}>
                    <NgoRequestsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/ngo/pickup"
                element={
                  <ProtectedRoute allowedRoles={['ngo']}>
                    <PickupConfirmationPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/ngo/pickup/:id"
                element={
                  <ProtectedRoute allowedRoles={['ngo']}>
                    <PickupConfirmationPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/ngo/profile"
                element={
                  <ProtectedRoute allowedRoles={['ngo']}>
                    <NgoProfilePage />
                  </ProtectedRoute>
                }
              />

              {/* Admin Protected Routes */}
              <Route
                path="/admin/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/verifications"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <VerificationManagementPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminUsersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/listings"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <ListingManagementPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/transactions"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminTransactionsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/complaints"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <ComplaintManagementPage />
                  </ProtectedRoute>
                }
              />
                <Route
                  path="/admin/analytics"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <PlatformAnalyticsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/knowledge-base"
                  element={
                    <ProtectedRoute allowedRoles={['admin']}>
                      <KnowledgeBasePage />
                    </ProtectedRoute>
                  }
                />

                {/* Fallback */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
              <SurplusGuardAIChatbot />
            </CartProvider>
            </AuthProvider>
          </LocationProvider>
        </LanguageProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
