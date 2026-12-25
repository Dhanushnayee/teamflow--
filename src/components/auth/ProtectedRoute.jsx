import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { normalizeNavRoleTier } from '../../utils/navigationConfig.js';

export default function ProtectedRoute({
  children,
  minRole = null,
  allowedRoles = null,
  allowedTiers = null,
  requiredPermission = null,
  requireVerified = false,
}) {
  const {
    isAuthenticated,
    isBootstrapping,
    user,
    activeRole,
    hasMinRole,
    hasRole,
    hasPermission,
    demoConfig,
  } = useAuth();
  const location = useLocation();

  if (isBootstrapping) {
    return (
      <div
        className="flex min-h-screen w-full items-center justify-center bg-slate-50 px-4"
        aria-busy="true"
        aria-label="Restoring workspace session"
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
          <p className="text-sm font-medium text-slate-600">Loading your TeamFlow workspace...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />;
  }

  if ((requireVerified || demoConfig?.require_email_verification) && !user?.is_verified) {
    return <Navigate to="/verify-email" state={{ email: user?.email }} replace />;
  }

  if (minRole && !hasMinRole(minRole)) {
    return <Navigate to="/forbidden" state={{ requiredRole: minRole }} replace />;
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !hasRole(allowedRoles)) {
    return <Navigate to="/forbidden" replace />;
  }

  if (Array.isArray(allowedTiers) && allowedTiers.length > 0) {
    const tier = normalizeNavRoleTier(activeRole || user?.role);
    if (!allowedTiers.includes(tier)) {
      return <Navigate to="/forbidden" replace />;
    }
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return <Navigate to="/forbidden" state={{ requiredPermission }} replace />;
  }

  return children;
}
