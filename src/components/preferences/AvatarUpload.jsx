import { useRef, useState } from 'react';
import { Trash2, Upload } from 'lucide-react';
import { getInitials, validateImageFileClient } from '../../utils/preferencesHelpers.js';

export default function AvatarUpload({
  name = '',
  avatarUrl = null,
  onUpload,
  onRemove,
  busy = false,
}) {
  const inputRef = useRef(null);
  const [error, setError] = useState('');

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const validationError = validateImageFileClient(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError('');
    try {
      await onUpload(file);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to upload avatar.');
    }
  };

  const handleRemove = async () => {
    setError('');
    try {
      await onRemove();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to remove avatar.');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-blue-600 to-indigo-600">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={name || 'Profile picture'}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="font-display text-xl font-bold text-white">
              {getInitials(name)}
            </span>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={handleFileChange}
              aria-label="Upload profile picture"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              {busy ? 'Uploading...' : avatarUrl ? 'Replace Photo' : 'Upload Photo'}
            </button>
            {avatarUrl ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleRemove}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Remove
              </button>
            ) : null}
          </div>
          <p className="text-xs text-slate-500">
            JPG, JPEG, PNG, or WebP up to 2 MB. File signatures are verified server-side.
          </p>
        </div>
      </div>

      {error ? (
        <p className="text-xs font-medium text-rose-600" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
