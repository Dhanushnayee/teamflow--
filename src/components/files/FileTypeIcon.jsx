import {
  File,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Presentation,
} from 'lucide-react';

export default function FileTypeIcon({ extension = '', className = 'h-5 w-5' }) {
  const ext = String(extension || '').toLowerCase();

  if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    return <ImageIcon className={`${className} text-violet-600`} aria-hidden="true" />;
  }
  if (ext === 'pdf') {
    return <FileText className={`${className} text-rose-600`} aria-hidden="true" />;
  }
  if (['xls', 'xlsx', 'csv'].includes(ext)) {
    return <FileSpreadsheet className={`${className} text-emerald-600`} aria-hidden="true" />;
  }
  if (['ppt', 'pptx'].includes(ext)) {
    return <Presentation className={`${className} text-amber-600`} aria-hidden="true" />;
  }
  if (['doc', 'docx', 'txt'].includes(ext)) {
    return <FileText className={`${className} text-blue-600`} aria-hidden="true" />;
  }
  if (ext === 'zip') {
    return <FileArchive className={`${className} text-slate-600`} aria-hidden="true" />;
  }
  return <File className={`${className} text-slate-500`} aria-hidden="true" />;
}
