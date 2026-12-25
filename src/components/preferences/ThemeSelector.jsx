import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { THEME_OPTIONS } from '../../utils/preferencesHelpers.js';

const THEME_ICONS = {
  light: Sun,
  dark: Moon,
  system: Monitor,
};

export default function ThemeSelector({ value = 'light', onChange, disabled = false }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Theme preference">
      {THEME_OPTIONS.map((option) => {
        const Icon = THEME_ICONS[option.value] || Sun;
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`relative flex flex-col items-start rounded-xl border p-4 text-left transition-all cursor-pointer disabled:opacity-50 ${
              selected
                ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
            }`}
          >
            <div className="flex w-full items-center justify-between">
              <span
                className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                  selected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              {selected ? (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-white">
                  <Check className="h-3 w-3" aria-hidden="true" />
                </span>
              ) : null}
            </div>
            <span className="mt-3 text-sm font-semibold text-slate-900">{option.label}</span>
            <span className="mt-1 text-xs leading-relaxed text-slate-500">
              {option.description}
            </span>
          </button>
        );
      })}
    </div>
  );
}
