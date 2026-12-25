import { useEffect, useState } from 'react';
import { useOrganization } from '../context/OrganizationContext.jsx';
import { listOrganizationEmployees } from '../services/organizationService.js';
import { listProjects } from '../services/projectService.js';
import { listTeams } from '../services/teamService.js';

export function useDocumentMetadata() {
  const { activeOrgId } = useOrganization();
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [members, setMembers] = useState([]);

  useEffect(() => {
    const orgId = activeOrgId || 1;
    const controller = new AbortController();

    Promise.all([
      listProjects({ organization: orgId, page_size: 100 }, controller.signal).catch(() => null),
      listTeams({ organization: orgId, page_size: 100 }, controller.signal).catch(() => null),
      listOrganizationEmployees(orgId, { page_size: 100 }, controller.signal).catch(() => null),
    ]).then(([projRes, teamRes, empRes]) => {
      if (controller.signal.aborted) return;
      setProjects(Array.isArray(projRes?.results) ? projRes.results : Array.isArray(projRes) ? projRes : []);
      setTeams(Array.isArray(teamRes?.results) ? teamRes.results : Array.isArray(teamRes) ? teamRes : []);
      setMembers(Array.isArray(empRes?.results) ? empRes.results : Array.isArray(empRes) ? empRes : []);
    });

    return () => controller.abort();
  }, [activeOrgId]);

  return { activeOrgId: activeOrgId || 1, projects, teams, members };
}
