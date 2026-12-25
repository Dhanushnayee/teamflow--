import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Paperclip, SendHorizontal } from 'lucide-react';
import AttachmentPreview from './AttachmentPreview.jsx';
import { validateAttachmentClient } from '../../utils/chatHelpers.js';

export default function MessageComposer({
  disabled = false,
  sending = false,
  uploadProgress = null,
  error = '',
  onSend,
  onTypingChange,
}) {
  const [text, setText] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [localError, setLocalError] = useState('');
  const fileInputRef = useRef(null);
  const imageInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        window.clearTimeout(typingTimeoutRef.current);
      }
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFilePick = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const validationError = validateAttachmentClient(file);
    if (validationError) {
      setLocalError(validationError);
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setLocalError('');
    setSelectedFile(file);
    setPreviewUrl(file.type.startsWith('image/') ? URL.createObjectURL(file) : '');
  };

  const clearAttachment = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl('');
    setLocalError('');
  };

  const triggerTyping = (hasValue) => {
    onTypingChange?.(hasValue);
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    if (hasValue) {
      typingTimeoutRef.current = window.setTimeout(() => {
        onTypingChange?.(false);
      }, 2200);
    }
  };

  const handleSubmit = async (event) => {
    event?.preventDefault();
    if (disabled || sending) return;
    const trimmed = text.trim();
    if (!trimmed && !selectedFile) return;

    setLocalError('');
    onTypingChange?.(false);
    const fileToSend = selectedFile;
    setText('');
    setSelectedFile(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl('');
    }
    await onSend?.({ content: trimmed, file: fileToSend });
  };

  const canSend = !disabled && !sending && (text.trim().length > 0 || Boolean(selectedFile));

  return (
    <form
      onSubmit={handleSubmit}
      className="shrink-0 border-t border-slate-200 bg-white px-4 py-3 sm:px-5"
    >
      {selectedFile ? (
        <div className="mb-2.5 max-w-sm">
          <AttachmentPreview
            localFile={selectedFile}
            previewUrl={previewUrl}
            progress={uploadProgress}
            onRemove={clearAttachment}
          />
        </div>
      ) : null}

      {localError || error ? (
        <p className="mb-2 text-xs text-rose-600" role="alert">
          {localError || error}
        </p>
      ) : null}

      <div className="flex items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/20 transition-colors">
        <div className="flex shrink-0 items-center gap-0.5">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={handleFilePick}
          />
          <input
            ref={imageInputRef}
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp"
            className="hidden"
            onChange={handleFilePick}
          />
          <button
            type="button"
            disabled={disabled || sending}
            onClick={() => fileInputRef.current?.click()}
            title="Attach file"
            aria-label="Attach file"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
          >
            <Paperclip className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={disabled || sending}
            onClick={() => imageInputRef.current?.click()}
            title="Attach image"
            aria-label="Attach image"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
          >
            <ImageIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <label htmlFor="chat-composer-input" className="sr-only">
          Write a message
        </label>
        <textarea
          id="chat-composer-input"
          rows={1}
          value={text}
          disabled={disabled}
          onChange={(e) => {
            setText(e.target.value);
            triggerTyping(e.target.value.trim().length > 0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          placeholder="Write a message... (Enter to send, Shift+Enter for new line)"
          className="max-h-32 min-h-[36px] flex-1 resize-none bg-transparent py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />

        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send message"
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <SendHorizontal className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">{sending ? 'Sending...' : 'Send'}</span>
        </button>
      </div>
    </form>
  );
}
