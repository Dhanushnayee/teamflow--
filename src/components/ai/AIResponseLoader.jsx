import { Loader2 } from 'lucide-react';

export default function AIResponseLoader({ label = 'Analyzing authorized TeamFlow records...' }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs text-blue-800">
      <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
