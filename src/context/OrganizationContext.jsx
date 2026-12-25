import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  extractApiErrorMessage,
  listOrganizations,
} from '../services/organizationService.js';
import Toast from '../components/organization/Toast.jsx';
import { useAuth } from './AuthContext.jsx';

const OrganizationContext = createContext(null);

export function OrganizationProvider({ children }) {
  const { isAuthenticated, user, setActiveOrgContext } = useAuth();
  const [organizations, setOrganizations] = useState([]);
  const [activeOrgId, setActiveOrgId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ id: Date.now(), message, type });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const refreshOrganizations = useCallback(async (preferredId = null) => {
    setLoading(true);
    setError('');
    try {
      const data = await listOrganizations();
      const rows = Array.isArray(data?.results) ? data.results : [];
      setOrganizations(rows);
      setActiveOrgId((current) => {
        if (preferredId && rows.some((org) => org.id === preferredId)) {
          return preferredId;
        }
        if (current && rows.some((org) => org.id === current)) {
          return current;
        }
        return rows[0]?.id ?? null;
      });
      return rows;
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load organizations.'));
      return [];
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setOrganizations([]);
      setActiveOrgId(null);
      setLoading(false);
      setError('');
      return;
    }
    refreshOrganizations(user?.organization_id || null);
  }, [isAuthenticated, user?.id, user?.organization_id, refreshOrganizations]);

  useEffect(() => {
    if (typeof setActiveOrgContext === 'function') {
      setActiveOrgContext(activeOrgId);
    }
  }, [activeOrgId, setActiveOrgContext]);

  const activeOrganization =
    organizations.find((org) => org.id === activeOrgId) || null;

  return (
    <OrganizationContext.Provider
      value={{
        organizations,
        activeOrgId,
        activeOrganization,
        setActiveOrgId,
        loading,
        error,
        refreshOrganizations,
        showToast,
      }}
    >
      {children}
      <Toast toast={toast} onDismiss={dismissToast} />
    </OrganizationContext.Provider>
  );
}

export function useOrganization() {
  const context = useContext(OrganizationContext);
  if (!context) {
    throw new Error('useOrganization must be used within an OrganizationProvider.');
  }
  return context;
}
