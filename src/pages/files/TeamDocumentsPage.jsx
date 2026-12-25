import { useState } from 'react';
import FileManager from '../../components/files/FileManager.jsx';
import { useDocumentMetadata } from '../../hooks/useDocumentMetadata.js';

export default function TeamDocumentsPage() {
  const { projects, teams, members } = useDocumentMetadata();
  const [selectedTeamId, setSelectedTeamId] = useState('');

  const activeTeam = teams.find((t) => String(t.id) === String(selectedTeamId));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Team Documents</h1>
          <p className="text-xs text-slate-500">
            Access playbooks, handoffs, and shared resources linked to each team.
          </p>
        </div>

        <div className="min-w-[220px]">
          <label htmlFor="team-docs-select" className="mb-1 block text-[11px] font-medium text-slate-600">
            Filter by Team
          </label>
          <select
            id="team-docs-select"
            value={selectedTeamId}
            onChange={(e) => setSelectedTeamId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
          >
            <option value="">All Teams</option>
            {teams.map((t) => (
              <option key={t.id} value={String(t.id)}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </header>

      <FileManager
        scope="all"
        fixedTeamId={selectedTeamId ? Number(selectedTeamId) : null}
        rootLabel={activeTeam ? activeTeam.name : 'All Teams'}
        projects={projects}
        teams={teams}
        members={members}
        emptyTitle={activeTeam ? `No documents for ${activeTeam.name}` : 'No team documents found'}
        emptyDescription="Upload shared team handbooks or resources into this view."
      />
    </div>
  );
}
