import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth, getRoleDashboardPath } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import authService from '../../services/authService';
import { Alert, Button, Input, Modal, PasswordInput } from '../../components/ui';
import { extractErrorMessage } from '../../services/api';

export const LoginPage = () => {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Forgot / Reset Password Modal
  const [resetMode, setResetMode] = useState(null); // null | 'forgot' | 'reset'
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [resetting, setResetting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await login({ email: email.trim(), password });
      showToast('Welcome back to SurplusGuard AI!', 'success');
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
    setResetting(true);
    try {
      const res = await authService.forgotPassword(resetEmail.trim());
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
    } finally {
      setResetting(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setResetMessage('');
    setResetting(true);
    try {
      await authService.resetPassword({ token: resetToken.trim(), newPassword });
      showToast('Password reset successfully! Please sign in.', 'success');
      setResetMode(null);
      setPassword('');
    } catch (err) {
      setResetMessage(extractErrorMessage(err));
    } finally {
      setResetting(false);
    }
  };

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
          <Link to="/register" className="font-label text-label-md text-primary hover:underline">
            Create an account
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-gutter-md py-gutter-xl">
        <div className="w-full max-w-md bg-surface border border-outline-variant rounded-xl p-gutter-lg sm:p-gutter-xl shadow-md flex flex-col gap-gutter-lg">
          <div className="text-center flex flex-col gap-1.5">
            <span className="self-center px-3 py-0.5 rounded-full bg-primary-container text-primary-forest font-label text-label-sm">
              Unified Portal Sign In
            </span>
            <h1 className="font-headline text-headline-lg-mobile sm:text-headline-lg text-on-surface">
              Welcome Back
            </h1>
            <p className="text-body-md text-on-surface-variant">
              Sign in to access your Customer, Restaurant, NGO, or Admin dashboard.
            </p>
          </div>

          {error && <Alert variant="error">{error}</Alert>}

          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            <Input
              label="Email address"
              type="email"
              required
              leftIcon="mail"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
            />

            <PasswordInput
              label="Password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setResetMode('forgot');
                  setResetMessage('');
                }}
                className="font-label text-label-sm text-primary hover:underline"
              >
                Forgot password?
              </button>
            </div>

            <Button type="submit" size="lg" loading={submitting} className="w-full">
              Sign In
            </Button>
          </form>

          <p className="text-center text-body-sm text-on-surface-variant border-t border-outline-variant pt-4">
            New to SurplusGuard AI?{' '}
            <Link to="/register" className="text-primary font-semibold hover:underline">
              Create your account
            </Link>
          </p>
        </div>
      </main>

      <Modal
        open={Boolean(resetMode)}
        onClose={() => setResetMode(null)}
        title={resetMode === 'forgot' ? 'Reset Your Password' : 'Enter New Password'}
        maxWidth="max-w-md"
      >
        {resetMessage && (
          <Alert variant="info" className="mb-3">
            {resetMessage}
          </Alert>
        )}

        {resetMode === 'forgot' ? (
          <form onSubmit={handleForgotSubmit} className="flex flex-col gap-gutter-md">
            <Input
              label="Account Email"
              type="email"
              required
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="Enter your registered email"
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setResetMode(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={resetting}>
                Request Reset
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleResetSubmit} className="flex flex-col gap-gutter-md">
            <Input
              label="Reset Token"
              type="text"
              required
              value={resetToken}
              onChange={(e) => setResetToken(e.target.value)}
              placeholder="Paste reset token"
            />
            <PasswordInput
              label="New Password (min 6 characters)"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password"
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setResetMode(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={resetting}>
                Update Password
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default LoginPage;
