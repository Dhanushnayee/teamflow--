import FileManager from '../../components/files/FileManager.jsx';
import { useDocumentMetadata } from '../../hooks/useDocumentMetadata.js';

export default function MyFilesPage() {
  const { projects, teams, members } = useDocumentMetadata();

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">My Files</h1>
        <p className="text-xs text-slate-500">
          Documents you uploaded across projects, teams, and workspace folders.
        </p>
      </header>

      <FileManager
        scope="mine"
        rootLabel="My Files"
        projects={projects}
        teams={teams}
        members={members}
        emptyTitle="You have not uploaded any files yet"
        emptyDescription="Upload a document here to keep track of your files and version history."
      />
    </div>
  );
}
