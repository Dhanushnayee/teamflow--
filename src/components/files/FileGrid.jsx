import FileCard from './FileCard.jsx';

export default function FileGrid({ files = [], onDownload, onPreview }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {files.map((file) => (
        <FileCard
          key={file.id}
          file={file}
          onDownload={onDownload}
          onPreview={onPreview}
        />
      ))}
    </div>
  );
}
