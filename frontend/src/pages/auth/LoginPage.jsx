import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, getRoleDashboardPath } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import authService from '../../services/authService';
import { extractErrorMessage } from '../../services/api';

export const LoginPage = () => {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Forgot / Reset Password Modal
  const [resetMode, setResetMode] = useState(null); // null | 'forgot' | 'reset'
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetMessage, setResetMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await login({ email, password });
      showToast('Welcome back to SurplusGuard!', 'success');
      const target = location.state?.from || getRoleDashboardPath(data.user?.role);
      navigate(target, { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid email or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setResetMessage('');
    try {
      const res = await authService.forgotPassword(resetEmail);
      const devToken = res.data?.devResetToken;
      if (devToken) {
        setResetToken(devToken);
        setResetMessage(
          `Development reset token generated automatically: ${devToken}. Enter your new password below.`
        );
      } else {
        setResetMessage(res.message);
      }
      setResetMode('reset');
    } catch (err) {
      setResetMessage(extractErrorMessage(err));
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setResetMessage('');
    try {
      await authService.resetPassword({ token: resetToken, newPassword });
      showToast('Password reset successfully! Please sign in.', 'success');
      setResetMode(null);
      setPassword('');
    } catch (err) {
      setResetMessage(extractErrorMessage(err));
    }
  };

  return (
    <div className="bg-background text-on-background font-body min-h-screen flex flex-col">
      <header className="bg-surface border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-gutter-md lg:px-gutter-lg h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-gutter-sm">
            <span className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                eco
              </span>
            </span>
            <span className="font-headline text-title-lg text-on-surface">SurplusGuard</span>
          </Link>
          <Link to="/register" className="font-label text-label-lg text-primary hover:underline">
            Create an account
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-gutter-md py-gutter-xl">
        <div className="w-full max-w-md bg-surface border border-outline-variant rounded-lg p-gutter-lg sm:p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
          <div className="text-center flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg-mobile sm:text-headline-lg text-on-surface">
              Welcome Back
            </h1>
            <p className="text-body-md text-on-surface-variant">
              Sign in to access your Customer, Restaurant, NGO, or Admin dashboard.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="bg-error-container border border-error text-on-error-container rounded-md p-gutter-sm text-body-sm font-medium"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Email address</span>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined absolute left-3 text-on-surface-variant text-title-md pointer-events-none"
                  aria-hidden="true"
                >
                  mail
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="customer1@surplusguard.in"
                  className="w-full rounded border border-outline-variant bg-surface pl-10 pr-gutter-md py-2.5 text-body-md text-on-surface placeholder:text-secondary-text focus:border-primary focus:ring-primary"
                />
              </div>
            </label>

            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Password</span>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined absolute left-3 text-on-surface-variant text-title-md pointer-events-none"
                  aria-hidden="true"
                >
                  lock
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded border border-outline-variant bg-surface pl-10 pr-10 py-2.5 text-body-md text-on-surface focus:border-primary focus:ring-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 text-on-surface-variant hover:text-on-surface"
                >
                  <span className="material-symbols-outlined text-title-md">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </label>

            <div className="flex items-center justify-end text-body-sm">
              <button
                type="button"
                onClick={() => {
                  setResetEmail(email);
                  setResetMessage('');
                  setResetMode('forgot');
                }}
                className="font-label text-label-md text-primary hover:underline"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-primary text-on-primary py-3 rounded font-label text-label-lg hover:bg-on-primary-container transition-colors disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Login'}
            </button>
          </form>

          <p className="text-center text-body-sm text-on-surface-variant">
            New to SurplusGuard?{' '}
            <Link to="/register" className="font-label text-label-md text-primary hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </main>

      {/* Forgot / Reset Password Modal */}
      {resetMode && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-gutter-md">
          <div className="bg-surface border border-outline-variant rounded-xl max-w-md w-full p-gutter-lg shadow-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-title-lg text-on-surface">
                {resetMode === 'forgot' ? 'Forgot Password' : 'Reset Password'}
              </h2>
              <button
                type="button"
                onClick={() => setResetMode(null)}
                className="text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            {resetMessage && (
              <div className="bg-info-container text-on-info-container rounded p-gutter-sm text-body-sm break-all">
                {resetMessage}
              </div>
            )}

            {resetMode === 'forgot' ? (
              <form onSubmit={handleForgotSubmit} className="flex flex-col gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Account Email</span>
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    className="rounded border border-outline-variant px-gutter-md py-2 text-body-md focus:border-primary focus:ring-primary"
                  />
                </label>
                <button
                  type="submit"
                  className="bg-primary text-on-primary py-2.5 rounded font-label text-label-md hover:bg-on-primary-container"
                >
                  Request Reset Token
                </button>
              </form>
            ) : (
              <form onSubmit={handleResetSubmit} className="flex flex-col gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">Reset Token</span>
                  <input
                    type="text"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    className="rounded border border-outline-variant px-gutter-md py-2 text-body-sm font-mono focus:border-primary focus:ring-primary"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-on-surface">New Password</span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="rounded border border-outline-variant px-gutter-md py-2 text-body-md focus:border-primary focus:ring-primary"
                  />
                </label>
                <button
                  type="submit"
                  className="bg-primary text-on-primary py-2.5 rounded font-label text-label-md hover:bg-on-primary-container"
                >
                  Update Password
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default LoginPage;
