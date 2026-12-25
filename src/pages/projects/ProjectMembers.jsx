import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import {
  addProjectMember,
  listProjectMembers,
  removeProjectMember,
  updateProjectMember,
} from '../../services/projectService.js';
import ProjectMemberList from '../../components/projects/ProjectMemberList.jsx';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';

export default function ProjectMembers() {
  const { project, refreshProject } = useOutletContext();
  const { showToast } = useOrganization();

  const [members, setMembers] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [removingMember, setRemovingMember] = useState(null);
  const [removing, setRemoving] = useState(false);

  const loadData = useCallback(
    async (signal) => {
      setLoading(true);
      try {
        const [memberData, empData] = await Promise.all([
          listProjectMembers(project.id, {}, signal),
          listOrganizationEmployees(
            project.organization,
            { page_size: 50, sort: 'full_name' },
            signal
          ),
        ]);
        setMembers(Array.isArray(memberData?.results) ? memberData.results : []);
        setEmployees(Array.isArray(empData?.results) ? empData.results : []);
      } catch {
        // Ignore cancellation
      } finally {
        setLoading(false);
      }
    },
    [project.id, project.organization]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const handleAddMember = async (payload) => {
    try {
      await addProjectMember(project.id, payload);
      showToast('Member assigned to project.');
      await Promise.all([loadData(), refreshProject()]);
    } catch (err) {
      throw new Error(extractApiErrorMessage(err, 'Unable to assign member.'));
    }
  };

  const handleRoleChange = async (member, nextRole) => {
    try {
      await updateProjectMember(project.id, member.id, { role: nextRole });
      showToast(`Updated role for ${member.employee?.full_name || 'member'}.`);
      await Promise.all([loadData(), refreshProject()]);
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to update member role.'), 'error');
    }
  };

  const handleConfirmRemove = async () => {
    if (!removingMember) return;
    setRemoving(true);
    try {
      await removeProjectMember(project.id, removingMember.id);
      showToast('Member removed from project.');
      setRemovingMember(null);
      await Promise.all([loadData(), refreshProject()]);
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to remove member.'), 'error');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <>
      <ProjectMemberList
        members={members}
        employees={employees}
        loading={loading}
        onAddMember={handleAddMember}
        onRoleChange={handleRoleChange}
        onRemoveMember={setRemovingMember}
      />

      <ConfirmDialog
        open={Boolean(removingMember)}
        title="Remove Project Member"
        description={`Remove "${removingMember?.employee?.full_name || ''}" from "${project.name}"? They will remain in the organization employee directory.`}
        confirmLabel="Remove Member"
        isDestructive
        loading={removing}
        onConfirm={handleConfirmRemove}
        onCancel={() => setRemovingMember(null)}
      />
    </>
  );
}
