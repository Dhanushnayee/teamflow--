import { useState } from 'react';
import { LayoutGrid, Palette, PanelLeft, Sparkles } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import { DENSITY_OPTIONS } from '../../utils/preferencesHelpers.js';
import SettingsNavigation from '../../components/preferences/SettingsNavigation.jsx';
import PreferenceSection from '../../components/preferences/PreferenceSection.jsx';
import ThemeSelector from '../../components/preferences/ThemeSelector.jsx';

export default function AppearanceSettingsPage() {
  const { showToast } = useOrganization();
  const { preferences, effectiveTheme, saveAppearance } = usePreferences();
  const [busy, setBusy] = useState(false);

  const update = async (patch, label) => {
    setBusy(true);
    try {
      await saveAppearance(patch);
      showToast(`${label} updated.`);
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to update appearance preference.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <SettingsNavigation />

      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Appearance & Layout
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Tune theme mode, interface density, sidebar layout, and motion sensitivity. Currently rendering in{' '}
          <span className="font-medium capitalize text-slate-900">{effectiveTheme}</span> mode.
        </p>
      </div>

      <PreferenceSection
        title="Color Theme"
        description="Choose Light, Dark, or follow your operating system preference."
        icon={Palette}
      >
        <ThemeSelector
          value={preferences.theme}
          disabled={busy}
          onChange={(theme) => update({ theme }, 'Theme')}
        />
      </PreferenceSection>

      <PreferenceSection
        title="Layout Density"
        description="Adjust vertical padding across tables, cards, and main workspace sections."
        icon={LayoutGrid}
      >
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Layout density">
          {DENSITY_OPTIONS.map((option) => {
            const selected = preferences.layout_density === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={busy}
                onClick={() => update({ layout_density: option.value }, 'Layout density')}
                className={`rounded-xl border p-4 text-left transition-all cursor-pointer disabled:opacity-50 ${
                  selected
                    ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                }`}
              >
                <p className="text-sm font-semibold text-slate-900">{option.label}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  {option.description}
                </p>
              </button>
            );
          })}
        </div>
      </PreferenceSection>

      <PreferenceSection
        title="Navigation & Accessibility"
        description="Control default sidebar state and reduce UI animations."
        icon={PanelLeft}
      >
        <div className="divide-y divide-slate-100">
          <div className="flex items-center justify-between gap-4 py-3">
            <div>
              <p className="text-sm font-medium text-slate-900">Collapse Sidebar by Default</p>
              <p className="text-xs text-slate-500">
                Keep the desktop navigation rail collapsed to icons for maximum workspace width.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(preferences.sidebar_collapsed)}
              aria-label="Toggle collapsed sidebar preference"
              disabled={busy}
              onClick={() =>
                update(
                  { sidebar_collapsed: !preferences.sidebar_collapsed },
                  'Sidebar preference'
                )
              }
              className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 ${
                preferences.sidebar_collapsed ? 'bg-blue-600' : 'bg-slate-200'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                  preferences.sidebar_collapsed ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 py-3">
            <div className="flex items-start gap-2">
              <Sparkles className="mt-0.5 h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-slate-900">Reduced Motion</p>
                <p className="text-xs text-slate-500">
                  Minimize transitions and animated effects throughout the interface.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(preferences.reduced_motion)}
              aria-label="Toggle reduced motion preference"
              disabled={busy}
              onClick={() =>
                update({ reduced_motion: !preferences.reduced_motion }, 'Reduced motion')
              }
              className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 ${
                preferences.reduced_motion ? 'bg-blue-600' : 'bg-slate-200'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                  preferences.reduced_motion ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </PreferenceSection>
    </div>
  );
}
