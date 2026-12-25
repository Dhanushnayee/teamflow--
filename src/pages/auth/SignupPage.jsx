import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import AuthLayout from '../../components/auth/AuthLayout.jsx';
import PasswordInput from '../../components/auth/PasswordInput.jsx';
import PasswordStrengthMeter from '../../components/auth/PasswordStrengthMeter.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  evaluatePasswordStrength,
  extractAuthError,
  extractAuthFieldErrors,
  isValidEmail,
  isValidUsername,
} from '../../utils/authHelpers.js';

export default function SignupPage() {
  const { register } = useAuth();
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    username: '',
    password: '',
    confirm_password: '',
    accepted_terms: false,
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successData, setSuccessData] = useState(null);

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: '' }));
    }
  }

  function validate() {
    const errors = {};
    if (form.full_name.trim().length < 2) {
      errors.full_name = 'Full name must be at least 2 characters.';
    }
    if (!isValidEmail(form.email)) {
      errors.email = 'Enter a valid email address.';
    }
    if (!isValidUsername(form.username)) {
      errors.username = 'Username must be 3–32 characters (letters, numbers, . _ -).';
    }
    if (!evaluatePasswordStrength(form.password).isStrong) {
      errors.password = 'Password must meet all strength criteria below.';
    }
    if (form.password !== form.confirm_password) {
      errors.confirm_password = 'Passwords do not match.';
    }
    if (!form.accepted_terms) {
      errors.accepted_terms = 'You must accept the Terms and Conditions.';
    }
    return errors;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');
    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      const data = await register({
        ...form,
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        username: form.username.trim(),
      });
      setSuccessData(data);
    } catch (err) {
      const serverFields = extractAuthFieldErrors(err);
      setFieldErrors(serverFields);
      setFormError(extractAuthError(err, 'Could not create your account.'));
    } finally {
      setSubmitting(false);
    }
  }

  if (successData) {
    return (
      <AuthLayout
        title="Check your email"
        subtitle="Your TeamFlow account has been created."
        footer={
          <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-700">
            Back to Sign in
          </Link>
        }
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Registration complete</p>
              <p className="text-xs leading-relaxed text-emerald-700">
                {successData.message}
              </p>
            </div>
          </div>

          {successData.preview_verification_token ? (
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900">
              <p className="font-semibold">Preview Verification Link</p>
              <p className="mt-1 text-blue-700">
                Email delivery is not configured in preview mode. Use this link to verify now:
              </p>
              <Link
                to={`/verify-email?token=${encodeURIComponent(successData.preview_verification_token)}`}
                className="mt-2 inline-block font-semibold text-blue-700 underline hover:text-blue-900"
              >
                Verify email address
              </Link>
            </div>
          ) : null}

          <Link
            to="/login"
            className="flex w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Continue to Sign in
          </Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Join your workspace and start collaborating with your team."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-700">
            Sign in
          </Link>
        </>
      }
    >
      {formError ? (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="signup-name" className="block text-sm font-medium text-slate-700">
            Full name<span className="ml-0.5 text-rose-500">*</span>
          </label>
          <input
            id="signup-name"
            type="text"
            value={form.full_name}
            onChange={(e) => updateField('full_name', e.target.value)}
            placeholder="Alex Rivera"
            autoComplete="name"
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {fieldErrors.full_name ? <p className="text-xs text-rose-600">{fieldErrors.full_name}</p> : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="signup-email" className="block text-sm font-medium text-slate-700">
              Email<span className="ml-0.5 text-rose-500">*</span>
            </label>
            <input
              id="signup-email"
              type="email"
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              placeholder="name@company.com"
              autoComplete="email"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            {fieldErrors.email ? <p className="text-xs text-rose-600">{fieldErrors.email}</p> : null}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-username" className="block text-sm font-medium text-slate-700">
              Username<span className="ml-0.5 text-rose-500">*</span>
            </label>
            <input
              id="signup-username"
              type="text"
              value={form.username}
              onChange={(e) => updateField('username', e.target.value)}
              placeholder="alex.rivera"
              autoComplete="username"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            {fieldErrors.username ? <p className="text-xs text-rose-600">{fieldErrors.username}</p> : null}
          </div>
        </div>

        <div>
          <PasswordInput
            id="signup-password"
            label="Password"
            value={form.password}
            onChange={(e) => updateField('password', e.target.value)}
            autoComplete="new-password"
            required
            error={fieldErrors.password}
          />
          <PasswordStrengthMeter password={form.password} />
        </div>

        <PasswordInput
          id="signup-confirm"
          label="Confirm password"
          value={form.confirm_password}
          onChange={(e) => updateField('confirm_password', e.target.value)}
          placeholder="Re-enter your password"
          autoComplete="new-password"
          required
          error={fieldErrors.confirm_password}
        />

        <div className="space-y-1">
          <label className="inline-flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={form.accepted_terms}
              onChange={(e) => updateField('accepted_terms', e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>
              I agree to the TeamFlow Terms of Service and Privacy Policy. New accounts receive
              standard member permissions.
            </span>
          </label>
          {fieldErrors.accepted_terms ? (
            <p className="text-xs text-rose-600">{fieldErrors.accepted_terms}</p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60 cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Creating account...
            </>
          ) : (
            'Create account'
          )}
        </button>
      </form>
    </AuthLayout>
  );
}
