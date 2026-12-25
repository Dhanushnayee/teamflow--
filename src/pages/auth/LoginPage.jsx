import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Loader2, ShieldCheck } from 'lucide-react';
import AuthLayout from '../../components/auth/AuthLayout.jsx';
import PasswordInput from '../../components/auth/PasswordInput.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  extractAuthError,
  getSafeRedirectPath,
} from '../../utils/authHelpers.js';
import { normalizeNavRoleTier } from '../../utils/navigationConfig.js';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, isBootstrapping, user, login, demoLogin, demoConfig, sessionNotice, clearSessionNotice } = useAuth();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoadingKey, setDemoLoadingKey] = useState('');
  const [error, setError] = useState('');
  const [unverifiedEmail, setUnverifiedEmail] = useState('');

  const hasExplicitFrom = Boolean(location.state?.from);
  const resolveLanding = (nextUser) => {
    const fallback = normalizeNavRoleTier(nextUser?.role) === 'employee' ? '/workspace' : '/';
    return hasExplicitFrom ? getSafeRedirectPath(location.state?.from, fallback) : fallback;
  };

  if (!isBootstrapping && isAuthenticated) {
    return <Navigate to={resolveLanding(user)} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setUnverifiedEmail('');
    clearSessionNotice();

    if (!identifier.trim() || !password) {
      setError('Please enter your email/username and password.');
      return;
    }

    setSubmitting(true);
    try {
      const nextUser = await login({
        identifier: identifier.trim(),
        password,
        remember_me: rememberMe,
      });
      navigate(resolveLanding(nextUser), { replace: true });
    } catch (err) {
      const code = err?.response?.data?.code;
      if (code === 'email_not_verified') {
        setUnverifiedEmail(err?.response?.data?.email || identifier.trim());
      }
      setError(extractAuthError(err, 'Invalid email/username or password.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoLogin(accountKey) {
    setError('');
    setUnverifiedEmail('');
    clearSessionNotice();
    setDemoLoadingKey(accountKey);
    try {
      const nextUser = await demoLogin(accountKey);
      navigate(resolveLanding(nextUser), { replace: true });
    } catch (err) {
      setError(extractAuthError(err, 'Demo login is currently unavailable.'));
    } finally {
      setDemoLoadingKey('');
    }
  }

  return (
    <AuthLayout
      title="Sign in to TeamFlow"
      subtitle="Access your projects, tasks, teams, and workspace collaboration tools."
      footer={
        <>
          New to TeamFlow?{' '}
          <Link to="/signup" className="font-semibold text-blue-600 hover:text-blue-700">
            Create an account
          </Link>
        </>
      }
    >
      {sessionNotice ? (
        <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{sessionNotice}</span>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="mb-4 space-y-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          {unverifiedEmail ? (
            <Link
              to={`/verify-email?email=${encodeURIComponent(unverifiedEmail)}`}
              className="inline-block font-semibold text-rose-800 underline hover:text-rose-900"
            >
              Resend verification email
            </Link>
          ) : null}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="login-identifier" className="block text-sm font-medium text-slate-700">
            Email or username
          </label>
          <input
            id="login-identifier"
            type="text"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="name@company.com"
            autoComplete="username"
            required
            disabled={submitting || Boolean(demoLoadingKey)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        <PasswordInput
          id="login-password"
          label="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
          disabled={submitting || Boolean(demoLoadingKey)}
        />

        <div className="flex items-center justify-between gap-2 text-xs">
          <label className="inline-flex items-center gap-2 text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Remember me (30 days)</span>
          </label>
          <Link to="/forgot-password" className="font-medium text-blue-600 hover:text-blue-700">
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={submitting || Boolean(demoLoadingKey)}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Signing in...
            </>
          ) : (
            <>
              Sign in
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      {demoConfig?.enabled && Array.isArray(demoConfig.accounts) && demoConfig.accounts.length > 0 ? (
        <div className="mt-6 border-t border-slate-200 pt-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
              <span>Explore Demo Workspace</span>
            </div>
            <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 border border-emerald-200">
              Instant Access
            </span>
          </div>

          <button
            type="button"
            onClick={() => handleDemoLogin(demoConfig.accounts[0]?.key || 'admin')}
            disabled={submitting || Boolean(demoLoadingKey)}
            className="mb-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-900 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
          >
            {demoLoadingKey === (demoConfig.accounts[0]?.key || 'admin') ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Opening Demo Workspace...
              </>
            ) : (
              <>
                Explore Demo
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </button>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {demoConfig.accounts.map((acc) => {
              const shortLabel =
                acc.key === 'admin'
                  ? 'Admin'
                  : acc.key === 'manager'
                    ? 'Manager'
                    : acc.key === 'employee'
                      ? 'Employee'
                      : acc.label;
              return (
                <button
                  key={acc.key}
                  type="button"
                  onClick={() => handleDemoLogin(acc.key)}
                  disabled={submitting || Boolean(demoLoadingKey)}
                  aria-label={`Demo Login as ${shortLabel}`}
                  className="flex flex-col items-center justify-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-center transition-colors hover:border-blue-300 hover:bg-blue-50/70 disabled:opacity-60 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-900">
                    {demoLoadingKey === acc.key ? (
                      <Loader2 className="h-3 w-3 animate-spin text-blue-600" aria-hidden="true" />
                    ) : null}
                    {shortLabel}
                  </span>
                  <span className="text-[10px] font-medium text-slate-500">Demo Login</span>
                </button>
              );
            })}
          </div>
          <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500">
            Uses an isolated sample workspace — no signup or email verification required.
          </p>
        </div>
      ) : null}
    </AuthLayout>
  );
}
