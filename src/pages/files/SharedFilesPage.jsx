import FileManager from '../../components/files/FileManager.jsx';
import { useDocumentMetadata } from '../../hooks/useDocumentMetadata.js';

export default function SharedFilesPage() {
  const { projects, teams, members } = useDocumentMetadata();

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">Shared With Me</h1>
        <p className="text-xs text-slate-500">
          Documents shared directly with you by colleagues with Viewer, Editor, or Owner access.
        </p>
      </header>

      <FileManager
        scope="shared"
        rootLabel="Shared With Me"
        showFolderSidebar={false}
        allowUpload={false}
        projects={projects}
        teams={teams}
        members={members}
        emptyTitle="Nothing shared with you yet"
        emptyDescription="When teammates share a document with you, it will appear here."
      />
    </div>
  );
}
