import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  getMyProfile,
  getOrganizationSettings,
  getPreferences,
  updateAppearancePreferences,
  updateLocalePreferences,
  updateMyProfile,
  updateOrganizationSettings,
  updatePreferences,
  uploadMyAvatar,
  deleteMyAvatar,
  uploadOrganizationLogo,
  deleteOrganizationLogo,
} from '../services/preferencesService.js';
import {
  DEFAULT_PREFERENCES,
  resolveEffectiveTheme,
} from '../utils/preferencesHelpers.js';
import { useOrganization } from './OrganizationContext.jsx';
import { useAuth } from './AuthContext.jsx';

const PREFS_CACHE_KEY = 'teamflow.preferences.cache.v1';
const SIDEBAR_STORAGE_KEY = 'teamflow.sidebar.collapsed';

const PreferencesContext = createContext(null);

function readCachedPreferences() {
  try {
    const raw = window.localStorage.getItem(PREFS_CACHE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return { ...DEFAULT_PREFERENCES, ...parsed };
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_PREFERENCES;
}

function writeCachedPreferences(prefs) {
  try {
    window.localStorage.setItem(PREFS_CACHE_KEY, JSON.stringify(prefs));
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(Boolean(prefs.sidebar_collapsed)));
  } catch {
    // Ignore storage errors
  }
}

function applyDocumentPreferences(prefs, prefersDark) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const effectiveTheme = resolveEffectiveTheme(prefs.theme, prefersDark);
  root.setAttribute('data-theme', effectiveTheme);
  root.setAttribute('data-density', prefs.layout_density === 'compact' ? 'compact' : 'comfortable');
  root.setAttribute('data-reduced-motion', prefs.reduced_motion ? 'true' : 'false');
  if (effectiveTheme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

function getSystemPrefersDark() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function PreferencesProvider({ children }) {
  const { isAuthenticated, user } = useAuth();
  const { activeOrgId } = useOrganization();
  const [profile, setProfile] = useState(null);
  const [preferences, setPreferences] = useState(readCachedPreferences);
  const [orgSettings, setOrgSettings] = useState(null);
  const [loading, setLoading] = useState(false);
  const [prefersDark, setPrefersDark] = useState(getSystemPrefersDark);

  // React to OS theme changes when theme === 'system'
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event) => setPrefersDark(event.matches);
    setPrefersDark(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

  // Apply theme/density/motion attributes immediately on root element
  useEffect(() => {
    applyDocumentPreferences(preferences, prefersDark);
    writeCachedPreferences(preferences);
  }, [preferences, prefersDark]);

  const refreshProfile = useCallback(async () => {
    const data = await getMyProfile();
    setProfile(data);
    return data;
  }, []);

  const refreshPreferences = useCallback(async () => {
    const data = await getPreferences();
    if (data && typeof data === 'object') {
      setPreferences({ ...DEFAULT_PREFERENCES, ...data });
    }
    return data;
  }, []);

  const refreshOrgSettings = useCallback(
    async (orgId = activeOrgId) => {
      if (!orgId) {
        setOrgSettings(null);
        return null;
      }
      try {
        const data = await getOrganizationSettings(orgId);
        setOrgSettings(data);
        return data;
      } catch {
        setOrgSettings(null);
        return null;
      }
    },
    [activeOrgId]
  );

  useEffect(() => {
    if (!isAuthenticated) {
      setProfile(null);
      setOrgSettings(null);
      setLoading(false);
      return undefined;
    }

    let active = true;
    const controller = new AbortController();

    async function loadInitial() {
      setLoading(true);
      setProfile(null);
      try {
        const [profileData, prefsData] = await Promise.all([
          getMyProfile(user?.membership_id || null, controller.signal),
          getPreferences(user?.membership_id || null, controller.signal),
        ]);
        if (!active) return;
        setProfile(profileData);
        if (prefsData && typeof prefsData === 'object') {
          setPreferences({ ...DEFAULT_PREFERENCES, ...prefsData });
        }
      } catch {
        // Keep cached preferences on transient failure
      } finally {
        if (active) setLoading(false);
      }
    }

    loadInitial();
    return () => {
      active = false;
      controller.abort();
    };
  }, [isAuthenticated, user?.id]);

  useEffect(() => {
    if (!isAuthenticated) {
      setOrgSettings(null);
      return;
    }
    refreshOrgSettings(activeOrgId);
  }, [isAuthenticated, activeOrgId, refreshOrgSettings]);

  const saveProfile = useCallback(async (patch) => {
    const updated = await updateMyProfile(patch);
    setProfile(updated);
    if (patch.timezone || patch.language) {
      setPreferences((prev) => ({
        ...prev,
        ...(patch.timezone ? { timezone: patch.timezone } : {}),
        ...(patch.language ? { language: patch.language } : {}),
      }));
    }
    return updated;
  }, []);

  const uploadAvatar = useCallback(async (file) => {
    const updated = await uploadMyAvatar(file);
    setProfile(updated);
    return updated;
  }, []);

  const removeAvatar = useCallback(async () => {
    const updated = await deleteMyAvatar();
    setProfile(updated);
    return updated;
  }, []);

  const savePreferences = useCallback(async (patch) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
    try {
      const updated = await updatePreferences(patch);
      setPreferences((prev) => ({ ...prev, ...updated }));
      return updated;
    } catch (err) {
      // Reload authoritative server state on failure
      try {
        const fresh = await getPreferences();
        setPreferences({ ...DEFAULT_PREFERENCES, ...fresh });
      } catch {
        // Keep state if offline
      }
      throw err;
    }
  }, []);

  const saveAppearance = useCallback(async (patch) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
    try {
      const updated = await updateAppearancePreferences(patch);
      setPreferences((prev) => ({ ...prev, ...updated }));
      return updated;
    } catch (err) {
      try {
        const fresh = await getPreferences();
        setPreferences({ ...DEFAULT_PREFERENCES, ...fresh });
      } catch {
        // Keep state if offline
      }
      throw err;
    }
  }, []);

  const saveLocale = useCallback(async (patch) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
    try {
      const updated = await updateLocalePreferences(patch);
      setPreferences((prev) => ({ ...prev, ...updated }));
      if (patch.timezone || patch.language) {
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                ...(patch.timezone ? { timezone: patch.timezone } : {}),
                ...(patch.language ? { language: patch.language } : {}),
              }
            : prev
        );
      }
      return updated;
    } catch (err) {
      try {
        const fresh = await getPreferences();
        setPreferences({ ...DEFAULT_PREFERENCES, ...fresh });
      } catch {
        // Keep state if offline
      }
      throw err;
    }
  }, []);

  const saveOrgSettings = useCallback(
    async (orgId, patch) => {
      const targetId = orgId || activeOrgId;
      const updated = await updateOrganizationSettings(targetId, patch);
      setOrgSettings(updated);
      return updated;
    },
    [activeOrgId]
  );

  const uploadLogo = useCallback(
    async (orgId, file) => {
      const targetId = orgId || activeOrgId;
      const updated = await uploadOrganizationLogo(targetId, file);
      setOrgSettings(updated);
      return updated;
    },
    [activeOrgId]
  );

  const removeLogo = useCallback(
    async (orgId) => {
      const targetId = orgId || activeOrgId;
      const updated = await deleteOrganizationLogo(targetId);
      setOrgSettings(updated);
      return updated;
    },
    [activeOrgId]
  );

  const effectiveTheme = useMemo(
    () => resolveEffectiveTheme(preferences.theme, prefersDark),
    [preferences.theme, prefersDark]
  );

  const value = useMemo(
    () => ({
      profile,
      preferences,
      orgSettings,
      loading,
      effectiveTheme,
      refreshProfile,
      refreshPreferences,
      refreshOrgSettings,
      saveProfile,
      uploadAvatar,
      removeAvatar,
      savePreferences,
      saveAppearance,
      saveLocale,
      saveOrgSettings,
      uploadLogo,
      removeLogo,
    }),
    [
      profile,
      preferences,
      orgSettings,
      loading,
      effectiveTheme,
      refreshProfile,
      refreshPreferences,
      refreshOrgSettings,
      saveProfile,
      uploadAvatar,
      removeAvatar,
      savePreferences,
      saveAppearance,
      saveLocale,
      saveOrgSettings,
      uploadLogo,
      removeLogo,
    ]
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used inside PreferencesProvider');
  }
  return ctx;
}
