import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import AuthLayout from '../../components/auth/AuthLayout.jsx';
import { requestPasswordReset } from '../../services/authService.js';
import { extractAuthError, isValidEmail } from '../../utils/authHelpers.js';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedMsg, setSubmittedMsg] = useState('');
  const [previewToken, setPreviewToken] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await requestPasswordReset(email.trim());
      setSubmittedMsg(res.message);
      if (res.preview_reset_token) {
        setPreviewToken(res.preview_reset_token);
      }
    } catch (err) {
      setError(extractAuthError(err, 'Could not process your request.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Forgot your password?"
      subtitle="Enter your email address and we will send you a secure reset link."
      footer={
        <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-700">
          Back to Sign in
        </Link>
      }
    >
      {submittedMsg ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
            <p className="text-xs leading-relaxed">{submittedMsg}</p>
          </div>
          {previewToken ? (
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900">
              <p className="font-semibold">Preview Reset Link</p>
              <Link
                to={`/reset-password?token=${encodeURIComponent(previewToken)}`}
                className="mt-1 inline-block font-semibold text-blue-700 underline"
              >
                Reset password now
              </Link>
            </div>
          ) : null}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error ? (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label htmlFor="forgot-email" className="block text-sm font-medium text-slate-700">
              Email address
            </label>
            <input
              id="forgot-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              autoComplete="email"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Send reset link
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
