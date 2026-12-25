import { Check, X } from 'lucide-react';
import { evaluatePasswordStrength } from '../../utils/authHelpers.js';

const CRITERIA = [
  { key: 'length', label: '8+ characters' },
  { key: 'uppercase', label: 'Uppercase letter' },
  { key: 'lowercase', label: 'Lowercase letter' },
  { key: 'number', label: 'Number' },
  { key: 'special', label: 'Special character' },
];

export default function PasswordStrengthMeter({ password }) {
  const result = evaluatePasswordStrength(password);
  if (!password) return null;

  return (
    <div className="space-y-2 pt-1" aria-live="polite">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-500">Password strength</span>
        <span className={`font-semibold ${result.textColor}`}>{result.label}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((segment) => (
          <div
            key={segment}
            className={`h-1.5 rounded-full transition-colors ${
              result.score >= segment ? result.color : 'bg-slate-200'
            }`}
          />
        ))}
      </div>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
        {CRITERIA.map((item) => {
          const met = result.checks[item.key];
          return (
            <li
              key={item.key}
              className={`inline-flex items-center gap-1 ${
                met ? 'text-emerald-600' : 'text-slate-400'
              }`}
            >
              {met ? (
                <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
              ) : (
                <X className="h-3 w-3 shrink-0" aria-hidden="true" />
              )}
              <span>{item.label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
