import { IMPLEMENTED_LANGUAGES } from '../../utils/preferencesHelpers.js';

export default function LanguageSelector({
  value = 'en',
  onChange,
  disabled = false,
  id = 'language-selector',
}) {
  return (
    <div className="space-y-1.5">
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-50"
      >
        {IMPLEMENTED_LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.label} — {lang.nativeLabel}
          </option>
        ))}
      </select>
      <p className="text-xs text-slate-500">
        Only genuinely implemented UI languages are available. Currently English is supported.
      </p>
    </div>
  );
}
