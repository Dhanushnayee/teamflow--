import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  History,
  KeyRound,
  Laptop,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldAlert,
  Trash2,
  UserX,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  changePassword,
  deactivateMyAccount,
  deleteMyAccount,
  listActiveSessions,
  listSecurityAuditLogs,
  resendVerificationEmail,
  revokeActiveSession,
} from '../../services/authService.js';
import {
  extractAuthError,
  extractAuthFieldErrors,
  evaluatePasswordStrength,
} from '../../utils/authHelpers.js';
import PreferenceSection from '../preferences/PreferenceSection.jsx';
import PasswordInput from './PasswordInput.jsx';
import PasswordStrengthMeter from './PasswordStrengthMeter.jsx';

function formatTimestamp(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function summarizeUserAgent(ua) {
  const raw = String(ua || 'Unknown device');
  if (raw.includes('Edg/')) return 'Microsoft Edge';
  if (raw.includes('Chrome/')) return 'Google Chrome';
  if (raw.includes('Firefox/')) return 'Mozilla Firefox';
  if (raw.includes('Safari/') && !raw.includes('Chrome/')) return 'Safari';
  if (raw.toLowerCase().includes('node') || raw.toLowerCase().includes('curl')) return 'API Client';
  return raw.length > 48 ? `${raw.slice(0, 48)}…` : raw;
}

const ACTION_LABELS = {
  register: 'Account created',
  login_success: 'Signed in',
  login_failed: 'Failed sign-in',
  login_locked: 'Account temporarily locked',
  login_disabled: 'Blocked sign-in (disabled)',
  demo_login: 'Demo session started',
  logout: 'Signed out',
  logout_all: 'Signed out all devices',
  token_refresh: 'Session renewed',
  token_reuse_detected: 'Session chain revoked',
  email_verified: 'Email verified',
  email_verification_resent: 'Verification link sent',
  password_reset_requested: 'Password reset requested',
  password_reset_completed: 'Password reset completed',
  password_changed: 'Password updated',
  session_revoked: 'Session revoked',
  account_deactivated: 'Account deactivated',
  account_deleted: 'Account deleted',
  role_updated: 'Member role updated',
};

export default function SessionSecurityPanel() {
  const navigate = useNavigate();
  const { user, logout, logoutAll, refreshUser } = useAuth();

  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditLoading, setAuditLoading] = useState(true);

  const [feedback, setFeedback] = useState({ type: '', message: '' });

  // Email verification resend
  const [resendLoading, setResendLoading] = useState(false);

  // Change password form
  const [pwForm, setPwForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [pwErrors, setPwErrors] = useState({});
  const [pwSubmitting, setPwSubmitting] = useState(false);

  // Session actions
  const [revokingId, setRevokingId] = useState(null);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  // Danger zone state
  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false);
  const [deactivating, setDeactivating] = useState(false);

  const [showDeleteForm, setShowDeleteForm] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleting, setDeleting] = useState(false);

  const loadSecurityData = useCallback(async () => {
    setSessionsLoading(true);
    setAuditLoading(true);
    try {
      const [sessionRows, logRows] = await Promise.allSettled([
        listActiveSessions(),
        listSecurityAuditLogs(),
      ]);
      if (sessionRows.status === 'fulfilled') {
        setSessions(Array.isArray(sessionRows.value) ? sessionRows.value : []);
      }
      if (logRows.status === 'fulfilled') {
        setAuditLogs(Array.isArray(logRows.value) ? logRows.value : []);
      }
    } finally {
      setSessionsLoading(false);
      setAuditLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSecurityData();
  }, [loadSecurityData]);

  const handleResendVerification = async () => {
    if (!user?.email) return;
    setResendLoading(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await resendVerificationEmail(user.email);
      setFeedback({
        type: 'success',
        message: res?.message || 'Verification instructions have been sent.',
      });
      await refreshUser().catch(() => {});
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractAuthError(err, 'Could not resend verification email.'),
      });
    } finally {
      setResendLoading(false);
    }
  };

  const handlePasswordChange = async (event) => {
    event.preventDefault();
    setPwErrors({});
    setFeedback({ type: '', message: '' });

    const strength = evaluatePasswordStrength(pwForm.new_password);
    const localErrors = {};
    if (!pwForm.current_password) {
      localErrors.current_password = 'Enter your current password.';
    }
    if (!strength.isStrong) {
      localErrors.new_password = 'Use at least 8 characters with upper, lower, number, and symbol.';
    }
    if (pwForm.new_password !== pwForm.confirm_password) {
      localErrors.confirm_password = 'New passwords do not match.';
    }
    if (Object.keys(localErrors).length > 0) {
      setPwErrors(localErrors);
      return;
    }

    setPwSubmitting(true);
    try {
      await changePassword(pwForm);
      setPwForm({ current_password: '', new_password: '', confirm_password: '' });
      await logout();
      navigate('/login', {
        replace: true,
        state: { notice: 'Password updated. Please sign in with your new password.' },
      });
    } catch (err) {
      setPwErrors(extractAuthFieldErrors(err));
      setFeedback({
        type: 'error',
        message: extractAuthError(err, 'Failed to update password.'),
      });
    } finally {
      setPwSubmitting(false);
    }
  };

  const handleRevokeSession = async (sessionId) => {
    setRevokingId(sessionId);
    setFeedback({ type: '', message: '' });
    try {
      await revokeActiveSession(sessionId);
      setSessions((prev) => prev.filter((item) => item.id !== sessionId));
      setFeedback({ type: 'success', message: 'Session revoked successfully.' });
      await loadSecurityData();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractAuthError(err, 'Could not revoke that session.'),
      });
    } finally {
      setRevokingId(null);
    }
  };

  const handleLogoutAll = async () => {
    setLoggingOutAll(true);
    setFeedback({ type: '', message: '' });
    try {
      await logoutAll();
      navigate('/login', {
        replace: true,
        state: { notice: 'You have been signed out from all devices.' },
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractAuthError(err, 'Failed to sign out of all devices.'),
      });
      setLoggingOutAll(false);
    }
  };

  const handleDeactivate = async () => {
    setDeactivating(true);
    setFeedback({ type: '', message: '' });
    try {
      await deactivateMyAccount();
      navigate('/login', {
        replace: true,
        state: { notice: 'Your account has been deactivated and all sessions were revoked.' },
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractAuthError(err, 'Unable to deactivate account.'),
      });
      setDeactivating(false);
    }
  };

  const handleDeleteAccount = async (event) => {
    event.preventDefault();
    setDeleting(true);
    setFeedback({ type: '', message: '' });
    try {
      await deleteMyAccount({
        password: deletePassword,
        confirmation: deleteConfirmation,
      });
      navigate('/login', {
        replace: true,
        state: { notice: 'Your account has been permanently deleted.' },
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: extractAuthError(err, 'Unable to delete account.'),
      });
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {feedback.message ? (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {feedback.type === 'error' ? (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      ) : null}

      <PreferenceSection
        title="Email Verification"
        description="Verify your email address to protect workspace access and recovery."
        icon={MailCheck}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-slate-900">{user?.email || '—'}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              {user?.is_verified
                ? 'Your email address is verified.'
                : 'Your email address has not been verified yet.'}
            </p>
          </div>
          {user?.is_verified ? (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Verified
            </span>
          ) : (
            <button
              type="button"
              onClick={handleResendVerification}
              disabled={resendLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${resendLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              {resendLoading ? 'Sending…' : 'Resend verification link'}
            </button>
          )}
        </div>
      </PreferenceSection>

      <PreferenceSection
        title="Password & Credentials"
        description="Changing your password signs out existing sessions across devices."
        icon={KeyRound}
      >
        {user?.is_demo ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
            Demo account passwords are protected and cannot be changed.
          </p>
        ) : (
          <form onSubmit={handlePasswordChange} className="space-y-4 max-w-lg" noValidate>
            <PasswordInput
              id="current-password"
              name="current_password"
              label="Current password"
              autoComplete="current-password"
              value={pwForm.current_password}
              onChange={(e) => setPwForm((prev) => ({ ...prev, current_password: e.target.value }))}
              error={pwErrors.current_password}
            />
            <div className="space-y-2">
              <PasswordInput
                id="new-password"
                name="new_password"
                label="New password"
                autoComplete="new-password"
                value={pwForm.new_password}
                onChange={(e) => setPwForm((prev) => ({ ...prev, new_password: e.target.value }))}
                error={pwErrors.new_password}
              />
              <PasswordStrengthMeter password={pwForm.new_password} />
            </div>
            <PasswordInput
              id="confirm-new-password"
              name="confirm_password"
              label="Confirm new password"
              autoComplete="new-password"
              value={pwForm.confirm_password}
              onChange={(e) => setPwForm((prev) => ({ ...prev, confirm_password: e.target.value }))}
              error={pwErrors.confirm_password}
            />
            <button
              type="submit"
              disabled={pwSubmitting}
              className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {pwSubmitting ? 'Updating password…' : 'Update password'}
            </button>
          </form>
        )}
      </PreferenceSection>

      <PreferenceSection
        title="Active Sessions"
        description="Review devices signed in to your account using secure HttpOnly refresh cookies."
        icon={Laptop}
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadSecurityData}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleLogoutAll}
              disabled={loggingOutAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              {loggingOutAll ? 'Signing out…' : 'Sign out all devices'}
            </button>
          </div>
        }
      >
        {sessionsLoading ? (
          <div className="space-y-2.5" aria-busy="true">
            <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
          </div>
        ) : sessions.length === 0 ? (
          <p className="text-sm text-slate-500">No active sessions recorded.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {sessions.map((session) => (
              <div
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-slate-900">
                      {summarizeUserAgent(session.user_agent)}
                    </p>
                    {session.is_current ? (
                      <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 border border-blue-200">
                        Current
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    IP: {session.ip_address || 'Unknown'} · Last active{' '}
                    {formatTimestamp(session.last_used_at || session.created_at)}
                    {session.remember_me ? ' · Remembered' : ''}
                  </p>
                </div>
                {!session.is_current ? (
                  <button
                    type="button"
                    onClick={() => handleRevokeSession(session.id)}
                    disabled={revokingId === session.id}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 hover:border-rose-200 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {revokingId === session.id ? 'Revoking…' : 'Revoke'}
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </PreferenceSection>

      <PreferenceSection
        title="Security Audit Log"
        description="Recent sign-ins, session changes, and account security events."
        icon={History}
      >
        {auditLoading ? (
          <div className="h-28 animate-pulse rounded-lg bg-slate-100" aria-busy="true" />
        ) : auditLogs.length === 0 ? (
          <p className="text-sm text-slate-500">No security events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-semibold">Event</th>
                  <th className="py-2 pr-4 font-semibold">IP Address</th>
                  <th className="py-2 font-semibold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {auditLogs.slice(0, 15).map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900">
                      {ACTION_LABELS[entry.action] || entry.action}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-500">
                      {entry.ip_address || '—'}
                    </td>
                    <td className="py-2.5 text-slate-500">
                      {formatTimestamp(entry.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PreferenceSection>

      <PreferenceSection
        title="Account Lifecycle"
        description="Deactivate or permanently remove your TeamFlow account."
        icon={AlertTriangle}
      >
        {user?.is_demo ? (
          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            Demo accounts cannot be deactivated or deleted.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/50 p-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">Deactivate account</p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Signs you out immediately and blocks future sign-ins until an administrator re-enables the account.
                </p>
              </div>
              {showDeactivateConfirm ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDeactivateConfirm(false)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleDeactivate}
                    disabled={deactivating}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60 cursor-pointer"
                  >
                    <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                    {deactivating ? 'Deactivating…' : 'Confirm deactivate'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowDeactivateConfirm(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50 cursor-pointer"
                >
                  <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                  Deactivate
                </button>
              )}
            </div>

            <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-rose-900">Delete account permanently</p>
                  <p className="mt-0.5 text-xs text-rose-700">
                    This permanently removes your login credentials and active sessions.
                  </p>
                </div>
                {!showDeleteForm ? (
                  <button
                    type="button"
                    onClick={() => setShowDeleteForm(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete account
                  </button>
                ) : null}
              </div>

              {showDeleteForm ? (
                <form onSubmit={handleDeleteAccount} className="space-y-3 max-w-md border-t border-rose-200/80 pt-3">
                  <PasswordInput
                    id="delete-account-password"
                    name="delete_password"
                    label="Confirm your password"
                    autoComplete="current-password"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                  />
                  <div>
                    <label htmlFor="delete-account-confirm" className="block text-sm font-medium text-slate-700 mb-1.5">
                      Type <span className="font-mono font-semibold text-rose-700">DELETE</span> to confirm
                    </label>
                    <input
                      id="delete-account-confirm"
                      type="text"
                      value={deleteConfirmation}
                      onChange={(e) => setDeleteConfirmation(e.target.value)}
                      placeholder="DELETE"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowDeleteForm(false);
                        setDeletePassword('');
                        setDeleteConfirmation('');
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={deleting || deleteConfirmation.trim() !== 'DELETE' || !deletePassword}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {deleting ? 'Deleting…' : 'Permanently delete'}
                    </button>
                  </div>
                </form>
              ) : null}
            </div>
          </div>
        )}
      </PreferenceSection>
    </div>
  );
}
