import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import authService from '../services/authService';
import { setUnauthorizedHandler } from '../services/api';

const AuthContext = createContext(null);

export const getRoleDashboardPath = (role) => {
  switch (role) {
    case 'customer':
      return '/customer/dashboard';
    case 'restaurant':
      return '/restaurant/dashboard';
    case 'ngo':
      return '/ngo/dashboard';
    case 'admin':
      return '/admin/dashboard';
    default:
      return '/';
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [restaurant, setRestaurant] = useState(null);
  const [demoMode, setDemoMode] = useState(false);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const res = await authService.getMe();
      setUser(res.data?.user || null);
      setRestaurant(res.data?.restaurant || null);
      setDemoMode(Boolean(res.data?.demoMode));
      return res.data?.user || null;
    } catch {
      setUser(null);
      setRestaurant(null);
      setDemoMode(false);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setRestaurant(null);
    });
  }, []);

  const login = async (credentials) => {
    const res = await authService.login(credentials);
    const loggedUser = res.data?.user;
    setUser(loggedUser);
    setRestaurant(res.data?.restaurant || null);
    setDemoMode(Boolean(res.data?.demoMode));
    return res.data;
  };

  const register = async (payload) => {
    const res = await authService.register(payload);
    setUser(res.data?.user || null);
    setRestaurant(res.data?.restaurant || null);
    setDemoMode(Boolean(res.data?.demoMode));
    return res.data;
  };

  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
      setRestaurant(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        restaurant,
        demoMode,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshUser,
        setUser,
        setRestaurant,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
