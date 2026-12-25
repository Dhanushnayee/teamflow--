import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Camera, Save, User } from 'lucide-react';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import SettingsNavigation from '../../components/preferences/SettingsNavigation.jsx';
import PreferenceSection from '../../components/preferences/PreferenceSection.jsx';
import AvatarUpload from '../../components/preferences/AvatarUpload.jsx';
import TimezoneSelector from '../../components/preferences/TimezoneSelector.jsx';
import LanguageSelector from '../../components/preferences/LanguageSelector.jsx';

export default function EditProfilePage() {
  const navigate = useNavigate();
  const { showToast } = useOrganization();
  const {
    profile,
    preferences,
    saveProfile,
    uploadAvatar,
    removeAvatar,
  } = usePreferences();

  const [form, setForm] = useState({
    full_name: '',
    job_title: '',
    phone: '',
    location: '',
    bio: '',
    timezone: 'UTC',
    language: 'en',
  });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (!profile) return;
    setForm({
      full_name: profile.full_name || '',
      job_title: profile.job_title || '',
      phone: profile.phone || '',
      location: profile.location || '',
      bio: profile.bio || '',
      timezone: profile.timezone || preferences?.timezone || 'UTC',
      language: profile.language || preferences?.language || 'en',
    });
  }, [profile, preferences?.timezone, preferences?.language]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setFieldErrors({});
    try {
      await saveProfile(form);
      showToast('Profile updated successfully.');
      navigate('/profile');
    } catch (err) {
      const serverErrors = err?.response?.data?.errors;
      if (serverErrors && typeof serverErrors === 'object') {
        setFieldErrors(serverErrors);
      }
      showToast(extractApiErrorMessage(err, 'Failed to update profile.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (file) => {
    setUploading(true);
    try {
      await uploadAvatar(file);
      showToast('Profile picture updated.');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to upload profile picture.'), 'error');
      throw err;
    } finally {
      setUploading(false);
    }
  };

  const handleAvatarRemove = async () => {
    setUploading(true);
    try {
      await removeAvatar();
      showToast('Profile picture removed.');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to remove profile picture.'), 'error');
      throw err;
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <SettingsNavigation />

      <div>
        <Link
          to="/profile"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to My Profile
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Edit Profile</h1>
        <p className="mt-1 text-sm text-slate-500">
          Update your display information, profile picture, bio, and regional defaults.
        </p>
      </div>

      <PreferenceSection
        title="Profile Picture"
        description="Upload a personal avatar displayed across the workspace topbar, sidebar, and profile."
        icon={Camera}
      >
        <AvatarUpload
          name={form.full_name || profile?.full_name}
          avatarUrl={profile?.avatar_url}
          busy={uploading}
          onUpload={handleAvatarUpload}
          onRemove={handleAvatarRemove}
        />
      </PreferenceSection>

      <PreferenceSection
        title="Personal Details"
        description="Role, department, employee ID, and organization email are managed by administrators."
        icon={User}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="profile-name" className="block text-sm font-medium text-slate-700">
                Full Name
              </label>
              <input
                id="profile-name"
                type="text"
                required
                value={form.full_name}
                onChange={(e) => setForm((prev) => ({ ...prev, full_name: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              {fieldErrors.full_name ? (
                <p className="text-xs text-rose-600">{fieldErrors.full_name}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-job" className="block text-sm font-medium text-slate-700">
                Job Title
              </label>
              <input
                id="profile-job"
                type="text"
                required
                value={form.job_title}
                onChange={(e) => setForm((prev) => ({ ...prev, job_title: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              {fieldErrors.job_title ? (
                <p className="text-xs text-rose-600">{fieldErrors.job_title}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-phone" className="block text-sm font-medium text-slate-700">
                Phone Number
              </label>
              <input
                id="profile-phone"
                type="text"
                value={form.phone}
                onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-location" className="block text-sm font-medium text-slate-700">
                Location
              </label>
              <input
                id="profile-location"
                type="text"
                placeholder="City, Country"
                value={form.location}
                onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="profile-bio" className="block text-sm font-medium text-slate-700">
                Bio
              </label>
              <textarea
                id="profile-bio"
                rows={4}
                maxLength={600}
                placeholder="Share a short summary about your focus areas and responsibilities."
                value={form.bio}
                onChange={(e) => setForm((prev) => ({ ...prev, bio: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <p className="text-xs text-slate-400 text-right tabular-nums">
                {form.bio.length}/600
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-tz" className="block text-sm font-medium text-slate-700">
                Timezone
              </label>
              <TimezoneSelector
                id="profile-tz"
                value={form.timezone}
                onChange={(timezone) => setForm((prev) => ({ ...prev, timezone }))}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-lang" className="block text-sm font-medium text-slate-700">
                Language
              </label>
              <LanguageSelector
                id="profile-lang"
                value={form.language}
                onChange={(language) => setForm((prev) => ({ ...prev, language }))}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-4">
            <Link
              to="/profile"
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </PreferenceSection>
    </div>
  );
}
