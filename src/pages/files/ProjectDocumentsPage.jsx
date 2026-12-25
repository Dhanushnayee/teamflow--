import { useState } from 'react';
import FileManager from '../../components/files/FileManager.jsx';
import { useDocumentMetadata } from '../../hooks/useDocumentMetadata.js';

export default function ProjectDocumentsPage() {
  const { projects, teams, members } = useDocumentMetadata();
  const [selectedProjectId, setSelectedProjectId] = useState('');

  const activeProject = projects.find((p) => String(p.id) === String(selectedProjectId));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Project Documents</h1>
          <p className="text-xs text-slate-500">
            Browse specifications, roadmaps, and checklists scoped to a specific project.
          </p>
        </div>

        <div className="min-w-[220px]">
          <label htmlFor="project-docs-select" className="mb-1 block text-[11px] font-medium text-slate-600">
            Filter by Project
          </label>
          <select
            id="project-docs-select"
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </header>

      <FileManager
        scope="all"
        fixedProjectId={selectedProjectId ? Number(selectedProjectId) : null}
        rootLabel={activeProject ? activeProject.name : 'All Projects'}
        projects={projects}
        teams={teams}
        members={members}
        emptyTitle={activeProject ? `No documents in ${activeProject.name}` : 'No project documents found'}
        emptyDescription="Upload project specs, plans, or release checklists directly into this view."
      />
    </div>
  );
}
