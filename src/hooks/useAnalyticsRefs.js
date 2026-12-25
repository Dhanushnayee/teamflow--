import { useEffect, useState } from 'react';
import { listOrganizationEmployees } from '../services/organizationService.js';
import { listProjects } from '../services/projectService.js';
import { listTeams } from '../services/teamService.js';

export function useAnalyticsRefs(activeOrgId) {
  const [teams, setTeams] = useState([]);
  const [projects, setProjects] = useState([]);
  const [employees, setEmployees] = useState([]);

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    Promise.all([
      listTeams({ organization: activeOrgId, page_size: 100 }, controller.signal).catch(() => ({ results: [] })),
      listProjects({ organization: activeOrgId, page_size: 100 }, controller.signal).catch(() => ({ results: [] })),
      listOrganizationEmployees(activeOrgId, { page_size: 100 }, controller.signal).catch(() => ({ results: [] })),
    ]).then(([tRes, pRes, eRes]) => {
      if (controller.signal.aborted) return;
      setTeams(Array.isArray(tRes?.results) ? tRes.results : []);
      setProjects(Array.isArray(pRes?.results) ? pRes.results : []);
      setEmployees(Array.isArray(eRes?.results) ? eRes.results : []);
    });
    return () => controller.abort();
  }, [activeOrgId]);

  return { teams, projects, employees };
}
