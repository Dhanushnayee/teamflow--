import FileManager from '../../components/files/FileManager.jsx';
import { useDocumentMetadata } from '../../hooks/useDocumentMetadata.js';

export default function RecentFilesPage() {
  const { projects, teams, members } = useDocumentMetadata();

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">Recent Files</h1>
        <p className="text-xs text-slate-500">
          Most recently uploaded documents across your accessible workspace locations.
        </p>
      </header>

      <FileManager
        scope="all"
        initialSort="-created_at"
        rootLabel="Recent Files"
        showFolderSidebar={false}
        projects={projects}
        teams={teams}
        members={members}
        emptyTitle="No recent uploads"
        emptyDescription="Newly uploaded files will appear at the top of this feed."
      />
    </div>
  );
}
