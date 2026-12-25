import FileManager from '../../components/files/FileManager.jsx';
import { useDocumentMetadata } from '../../hooks/useDocumentMetadata.js';

export default function AllFilesPage() {
  const { projects, teams, members } = useDocumentMetadata();

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">All Files</h1>
        <p className="text-xs text-slate-500">
          Central document library across the organization, projects, teams, and folders.
        </p>
      </header>

      <FileManager
        scope="all"
        rootLabel="All Files"
        projects={projects}
        teams={teams}
        members={members}
        emptyTitle="No documents yet"
        emptyDescription="Upload your first PDF, Office document, image, CSV, text file, or ZIP archive."
      />
    </div>
  );
}
