import { useState } from 'react';
import { Globe, Palette, Save } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import SettingsNavigation from '../../components/preferences/SettingsNavigation.jsx';
import PreferenceSection from '../../components/preferences/PreferenceSection.jsx';
import ThemeSelector from '../../components/preferences/ThemeSelector.jsx';
import TimezoneSelector from '../../components/preferences/TimezoneSelector.jsx';
import LanguageSelector from '../../components/preferences/LanguageSelector.jsx';
import DateFormatSelector from '../../components/preferences/DateFormatSelector.jsx';

export default function PersonalPreferencesPage() {
  const { showToast } = useOrganization();
  const { preferences, saveAppearance, saveLocale } = usePreferences();
  const [savingTheme, setSavingTheme] = useState(false);
  const [savingLocale, setSavingLocale] = useState(false);

  const handleThemeChange = async (theme) => {
    setSavingTheme(true);
    try {
      await saveAppearance({ theme });
      showToast(`Theme switched to ${theme}.`);
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to update theme.'), 'error');
    } finally {
      setSavingTheme(false);
    }
  };

  const handleLocaleUpdate = async (patch) => {
    setSavingLocale(true);
    try {
      await saveLocale(patch);
      showToast('Regional preference saved.');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to update regional setting.'), 'error');
    } finally {
      setSavingLocale(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <SettingsNavigation />

      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Personal Preferences
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Customize your personal appearance, language, timezone, and date/time formatting.
        </p>
      </div>

      <PreferenceSection
        title="Theme"
        description="Applied immediately across all TeamFlow pages and persisted across sessions."
        icon={Palette}
      >
        <ThemeSelector
          value={preferences.theme}
          disabled={savingTheme}
          onChange={handleThemeChange}
        />
      </PreferenceSection>

      <PreferenceSection
        title="Language & Region"
        description="Controls how dates, times, and timestamps are displayed throughout the workspace."
        icon={Globe}
      >
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="pref-language" className="block text-sm font-medium text-slate-700">
                Interface Language
              </label>
              <LanguageSelector
                id="pref-language"
                value={preferences.language}
                disabled={savingLocale}
                onChange={(language) => handleLocaleUpdate({ language })}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pref-timezone" className="block text-sm font-medium text-slate-700">
                Timezone
              </label>
              <TimezoneSelector
                id="pref-timezone"
                value={preferences.timezone}
                disabled={savingLocale}
                onChange={(timezone) => handleLocaleUpdate({ timezone })}
              />
            </div>
          </div>

          <DateFormatSelector
            dateFormat={preferences.date_format}
            timeFormat={preferences.time_format}
            timezone={preferences.timezone}
            disabled={savingLocale}
            onDateFormatChange={(date_format) => handleLocaleUpdate({ date_format })}
            onTimeFormatChange={(time_format) => handleLocaleUpdate({ time_format })}
          />

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Changes save automatically when selected.</span>
          </div>
        </div>
      </PreferenceSection>
    </div>
  );
}
