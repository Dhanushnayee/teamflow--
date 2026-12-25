import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Loader2 } from 'lucide-react';
import { startProviderOAuth } from '../../services/integrationService.js';
import {
  extractIntegrationError,
  isTrustedOAuthOrigin,
} from '../../utils/integrationHelpers.js';

export default function OAuthConnectButton({
  provider,
  label = 'Connect',
  orgId,
  disabled = false,
  onConnected,
  onError,
  className = '',
}) {
  const [connecting, setConnecting] = useState(false);
  const popupRef = useRef(null);
  const pollRef = useRef(null);

  const stopPolling = () => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
  };

  useEffect(() => {
    const handleMessage = (event) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        onConnected?.(event.data.provider || provider);
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        onError?.(event.data.error || 'Authorization was declined or failed.');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [onConnected, onError, provider]);

  async function handleClick() {
    if (connecting || disabled) return;
    setConnecting(true);
    try {
      const data = await startProviderOAuth(provider, orgId);
      const authUrl = data?.authorization_url || data?.url;
      if (!authUrl) {
        throw new Error('Server did not return a valid authorization URL.');
      }
      const popup = window.open(authUrl, 'teamflow_oauth_popup', 'width=620,height=720');
      if (!popup) {
        setConnecting(false);
        onError?.('Popup window was blocked. Please allow popups for this site and try again.');
        return;
      }
      popupRef.current = popup;
      stopPolling();
      pollRef.current = window.setInterval(() => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
      }, 500);
    } catch (err) {
      setConnecting(false);
      onError?.(extractIntegrationError(err, 'Unable to start OAuth authorization.'));
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={connecting || disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${className}`}
    >
      {connecting ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          Connecting…
        </>
      ) : (
        <>
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </>
      )}
    </button>
  );
}
