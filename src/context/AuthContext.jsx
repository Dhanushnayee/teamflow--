import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  clearAccessToken,
  demoLoginUser,
  fetchCurrentUser,
  getDemoConfig,
  loginUser,
  logoutAllDevices,
  logoutUser,
  refreshAccessToken,
  registerUser,
  setOnSessionExpired,
} from '../services/authService.js';
import { hasAnyRole, roleAtLeast } from '../utils/authHelpers.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [activeOrgOverrideId, setActiveOrgOverrideId] = useState(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [sessionNotice, setSessionNotice] = useState('');
  const [demoConfig, setDemoConfig] = useState({
    enabled: false,
    require_email_verification: false,
    accounts: [],
  });

  useEffect(() => {
    setOnSessionExpired(() => {
      setUser(null);
      setActiveOrgOverrideId(null);
      setSessionNotice('Your session has expired. Please sign in again.');
    });
    return () => setOnSessionExpired(null);
  }, []);

  // Restore active session silently via HttpOnly refresh cookie on initial load
  useEffect(() => {
    let active = true;
    async function bootstrap() {
      try {
        const [demoRes, refreshRes] = await Promise.allSettled([
          getDemoConfig(),
          refreshAccessToken({ silent: true }),
        ]);
        if (!active) return;
        if (demoRes.status === 'fulfilled' && demoRes.value) {
          setDemoConfig(demoRes.value);
        }
        if (refreshRes.status === 'fulfilled' && refreshRes.value?.user) {
          setUser(refreshRes.value.user);
          setActiveOrgOverrideId(null);
          setSessionNotice('');
        } else {
          clearAccessToken();
          setUser(null);
          setActiveOrgOverrideId(null);
        }
      } finally {
        if (active) setIsBootstrapping(false);
      }
    }
    bootstrap();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    clearAccessToken();
    const data = await loginUser(credentials);
    setActiveOrgOverrideId(null);
    setUser(data.user);
    setSessionNotice('');
    return data.user;
  }, []);

  const demoLogin = useCallback(async (roleKey) => {
    clearAccessToken();
    const data = await demoLoginUser(roleKey);
    setActiveOrgOverrideId(null);
    setUser(data.user);
    setSessionNotice('');
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    return registerUser(payload);
  }, []);

  const logout = useCallback(async () => {
    await logoutUser();
    setUser(null);
    setActiveOrgOverrideId(null);
    setSessionNotice('');
  }, []);

  const logoutAll = useCallback(async () => {
    const res = await logoutAllDevices();
    setUser(null);
    setActiveOrgOverrideId(null);
    setSessionNotice('Signed out from all devices.');
    return res;
  }, []);

  const refreshUser = useCallback(async () => {
    const latest = await fetchCurrentUser();
    setUser(latest);
    return latest;
  }, []);

  const clearSessionNotice = useCallback(() => setSessionNotice(''), []);

  // Multi-org aware active membership & role calculation
  const activeMembership = useMemo(() => {
    if (!user) return null;
    const list = Array.isArray(user.memberships) ? user.memberships : [];
    const targetOrgId = activeOrgOverrideId ?? user.organization_id;
    if (targetOrgId != null) {
      const matched = list.find((m) => Number(m.organization_id) === Number(targetOrgId));
      if (matched) return matched;
    }
    return list[0] || null;
  }, [user, activeOrgOverrideId]);

  const activeRole = useMemo(() => {
    if (!user) return null;
    if (user.is_super_admin) return 'super_admin';
    return activeMembership?.role || user.role || 'employee';
  }, [user, activeMembership]);

  const permissions = useMemo(() => {
    if (!user) return [];
    if (activeMembership && Array.isArray(activeMembership.permissions)) {
      return activeMembership.permissions;
    }
    return Array.isArray(user.permissions) ? user.permissions : [];
  }, [user, activeMembership]);

  const hasMinRole = useCallback(
    (minRole) => Boolean(activeRole && roleAtLeast(activeRole, minRole)),
    [activeRole]
  );

  const hasRole = useCallback(
    (allowedRoles) => Boolean(activeRole && hasAnyRole(activeRole, allowedRoles)),
    [activeRole]
  );

  const hasPermission = useCallback(
    (permissionKey) => {
      if (!user) return false;
      if (user.is_super_admin) return true;
      if (!permissionKey) return true;
      return permissions.includes(permissionKey);
    },
    [user, permissions]
  );

  const value = useMemo(
    () => ({
      user,
      activeMembership,
      activeRole,
      permissions,
      setActiveOrgContext: setActiveOrgOverrideId,
      isAuthenticated: Boolean(user),
      isBootstrapping,
      sessionNotice,
      clearSessionNotice,
      demoConfig,
      login,
      demoLogin,
      register,
      logout,
      logoutAll,
      refreshUser,
      hasMinRole,
      hasRole,
      hasPermission,
    }),
    [
      user,
      activeMembership,
      activeRole,
      permissions,
      isBootstrapping,
      sessionNotice,
      clearSessionNotice,
      demoConfig,
      login,
      demoLogin,
      register,
      logout,
      logoutAll,
      refreshUser,
      hasMinRole,
      hasRole,
      hasPermission,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
