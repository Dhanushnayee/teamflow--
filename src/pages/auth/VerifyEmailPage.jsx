import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, KeyRound, Loader2, Mail, RefreshCw } from 'lucide-react';
import AuthLayout from '../../components/auth/AuthLayout.jsx';
import {
  requestOtpCode,
  resendOtpCode,
  resendVerificationEmail,
  verifyEmailToken,
  verifyOtpCode,
} from '../../services/authService.js';
import { extractAuthError } from '../../utils/authHelpers.js';

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const token = searchParams.get('token') || '';
  const initialEmail = searchParams.get('email') || location.state?.email || '';

  const [mode, setMode] = useState('link');
  const [status, setStatus] = useState(token ? 'verifying' : 'idle');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [sending, setSending] = useState(false);
  const [previewToken, setPreviewToken] = useState('');

  // OTP state (never logs or stores received OTP codes)
  const [otpCode, setOtpCode] = useState('');
  const [otpSentCount, setOtpSentCount] = useState(0);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpStatus, setOtpStatus] = useState('idle');
  const [otpMessage, setOtpMessage] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpProvider, setOtpProvider] = useState('');

  useEffect(() => {
    if (!token) return;
    let active = true;
    setStatus('verifying');
    verifyEmailToken(token)
      .then((res) => {
        if (!active) return;
        setStatus('success');
        setMessage(res.message || 'Your email address has been verified.');
      })
      .catch((err) => {
        if (!active) return;
        setStatus('error');
        setMessage(extractAuthError(err, 'Verification link is invalid or has expired.'));
      });
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setTimeout(() => {
      setOtpCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [otpCooldown]);

  async function handleResend(e) {
    e.preventDefault();
    if (!email.trim()) return;
    setSending(true);
    setMessage('');
    setPreviewToken('');
    try {
      const res = await resendVerificationEmail(email.trim());
      setStatus('resent');
      setMessage(res.message);
      if (res.preview_verification_token) {
        setPreviewToken(res.preview_verification_token);
      }
    } catch (err) {
      setStatus('error');
      setMessage(extractAuthError(err, 'Could not resend verification email.'));
    } finally {
      setSending(false);
    }
  }

  async function handleSendOtp(isResend = false) {
    const trimmed = email.trim();
    if (!trimmed) {
      setOtpStatus('error');
      setOtpMessage('Please enter your email address first.');
      return;
    }
    setOtpSending(true);
    setOtpMessage('');
    try {
      const res = isResend
        ? await resendOtpCode(trimmed, 'email_verification')
        : await requestOtpCode(trimmed, 'email_verification');
      setOtpSentCount((c) => c + 1);
      setOtpStatus('sent');
      setOtpProvider(res.provider || '');
      setOtpMessage(res.message || 'A fresh verification code has been sent to your email.');
      const nextCooldown = Number(res.retry_after_seconds);
      setOtpCooldown(Number.isFinite(nextCooldown) && nextCooldown > 0 ? Math.ceil(nextCooldown) : 0);
      setOtpCode('');
    } catch (err) {
      const data = err?.response?.data;
      const wait = Number(data?.retry_after_seconds);
      if (Number.isFinite(wait) && wait > 0) {
        setOtpCooldown(Math.ceil(wait));
      }
      setOtpStatus('error');
      setOtpMessage(extractAuthError(err, 'Could not send verification code. Please try again.'));
    } finally {
      setOtpSending(false);
    }
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    const trimmedEmail = email.trim();
    const trimmedCode = otpCode.trim();
    if (!trimmedEmail || !trimmedCode) {
      setOtpStatus('error');
      setOtpMessage('Enter both your email address and the verification code.');
      return;
    }
    setOtpVerifying(true);
    setOtpMessage('');
    try {
      const res = await verifyOtpCode(trimmedEmail, trimmedCode, 'email_verification');
      setOtpStatus('success');
      setStatus('success');
      setMessage(res.message || 'Your email address has been verified.');
      setOtpCode('');
    } catch (err) {
      setOtpStatus('error');
      setOtpMessage(extractAuthError(err, 'Verification code is invalid or expired.'));
    } finally {
      setOtpVerifying(false);
    }
  }

  return (
    <AuthLayout
      title="Email verification"
      subtitle="Verify your email address to unlock full TeamFlow workspace access."
      footer={
        <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-700">
          Back to Sign in
        </Link>
      }
    >
      {status === 'verifying' ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <Loader2 className="h-7 w-7 animate-spin text-blue-600" aria-hidden="true" />
          <p className="text-sm text-slate-600">Verifying your email address...</p>
        </div>
      ) : null}

      {status === 'success' ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{message}</span>
          </div>
          <Link
            to="/login"
            className="flex w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Sign in to TeamFlow
          </Link>
        </div>
      ) : null}

      {status !== 'verifying' && status !== 'success' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setMode('link')}
              className={`rounded-md px-3 py-1.5 transition cursor-pointer ${
                mode === 'link' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Verification Link
            </button>
            <button
              type="button"
              onClick={() => setMode('otp')}
              className={`rounded-md px-3 py-1.5 transition cursor-pointer ${
                mode === 'otp' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              One-Time Code (OTP)
            </button>
          </div>

          {mode === 'link' ? (
            <div className="space-y-4">
              {status === 'error' ? (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{message}</span>
                </div>
              ) : null}

              {status === 'resent' ? (
                <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                  <p>{message}</p>
                  {previewToken ? (
                    <Link
                      to={`/verify-email?token=${encodeURIComponent(previewToken)}`}
                      className="inline-block font-semibold underline"
                    >
                      Open preview verification link
                    </Link>
                  ) : null}
                </div>
              ) : null}

              <form onSubmit={handleResend} className="space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor="verify-email-input" className="block text-sm font-medium text-slate-700">
                    Email address
                  </label>
                  <input
                    id="verify-email-input"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <button
                  type="submit"
                  disabled={sending}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Mail className="h-4 w-4" aria-hidden="true" />}
                  Resend verification email
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-4">
              {otpStatus === 'error' && otpMessage ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{otpMessage}</span>
                </div>
              ) : null}

              {otpStatus === 'sent' && otpMessage ? (
                <div
                  role="status"
                  className="space-y-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800"
                >
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    <span>{otpMessage}</span>
                  </div>
                  {otpProvider ? (
                    <p className="pl-6 text-[11px] text-emerald-700">
                      Delivery provider: {otpProvider}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label htmlFor="otp-email-input" className="block text-sm font-medium text-slate-700">
                  Email address
                </label>
                <input
                  id="otp-email-input"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <button
                type="button"
                onClick={() => handleSendOtp(otpSentCount > 0)}
                disabled={otpSending || otpCooldown > 0}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60 cursor-pointer"
              >
                {otpSending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                )}
                {otpSending
                  ? 'Sending OTP…'
                  : otpCooldown > 0
                    ? `Resend OTP in ${otpCooldown}s`
                    : otpSentCount > 0
                      ? 'Resend OTP'
                      : 'Send OTP'}
              </button>

              <form onSubmit={handleVerifyOtp} className="space-y-3 border-t border-slate-200 pt-3">
                <div className="space-y-1.5">
                  <label htmlFor="otp-code-input" className="block text-sm font-medium text-slate-700">
                    Verification code
                  </label>
                  <input
                    id="otp-code-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{4,10}"
                    maxLength={10}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D+/g, ''))}
                    placeholder="Enter 6-digit code"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm tracking-widest text-slate-900 placeholder:tracking-normal placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <button
                  type="submit"
                  disabled={otpVerifying || !otpCode.trim()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
                >
                  {otpVerifying ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <KeyRound className="h-4 w-4" aria-hidden="true" />
                  )}
                  {otpVerifying ? 'Verifying…' : 'Verify Code'}
                </button>
              </form>
            </div>
          )}
        </div>
      ) : null}
    </AuthLayout>
  );
}
