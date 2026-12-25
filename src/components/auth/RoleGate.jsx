import { useAuth } from '../../context/AuthContext.jsx';

export default function RoleGate({ minRole = null, allowedRoles = null, fallback = null, children }) {
  const { hasMinRole, hasRole } = useAuth();
  if (minRole && !hasMinRole(minRole)) return fallback;
  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !hasRole(allowedRoles)) return fallback;
  return children;
}
