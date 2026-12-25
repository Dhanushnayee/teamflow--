import crypto from 'node:crypto';
import net from 'node:net';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;
const REPLAY_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_REPLAY_ENTRIES = 5000;
const WEBHOOK_TIMESTAMP_TOLERANCE_SEC = 300; // 5 minutes

export const STATE_COOKIE_NAME = 'oauth_state_nonce';

const globalStore = globalThis;
if (!globalStore.__teamflowOAuthPendingStates) {
  globalStore.__teamflowOAuthPendingStates = new Map();
}
if (!globalStore.__teamflowWebhookReplayCache) {
  globalStore.__teamflowWebhookReplayCache = new Map();
}
if (!globalStore.__teamflowEphemeralEncKey) {
  globalStore.__teamflowEphemeralEncKey = crypto.randomBytes(32);
}

const pendingStates = globalStore.__teamflowOAuthPendingStates;
const replayCache = globalStore.__teamflowWebhookReplayCache;

export function getEncryptionKey() {
  const raw = String(process.env.INTEGRATION_ENCRYPTION_KEY || '').trim();
  if (!raw) {
    return { key: globalStore.__teamflowEphemeralEncKey, ephemeral: true };
  }
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return { key: Buffer.from(raw, 'hex'), ephemeral: false };
  }
  try {
    const decoded = Buffer.from(raw, 'base64');
    if (decoded.length === 32) {
      return { key: decoded, ephemeral: false };
    }
  } catch {
    // Fall through to SHA-256 key derivation
  }
  const derived = crypto.createHash('sha256').update(raw, 'utf8').digest();
  return { key: derived, ephemeral: false };
}

export function isEncryptionKeyConfigured() {
  return Boolean(String(process.env.INTEGRATION_ENCRYPTION_KEY || '').trim());
}

/**
 * Encrypts sensitive strings (OAuth tokens, webhook secrets) using AES-256-GCM.
 */
export function encryptSecret(plaintext, keyOverride = null) {
  if (plaintext === null || plaintext === undefined || plaintext === '') {
    return '';
  }
  const key = keyOverride || getEncryptionKey().key;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypts AES-256-GCM payloads encrypted by encryptSecret.
 */
export function decryptSecret(ciphertext, keyOverride = null) {
  if (!ciphertext || typeof ciphertext !== 'string') {
    return '';
  }
  const parts = ciphertext.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted secret envelope.');
  }
  const b64Re = /^[A-Za-z0-9+/]*={0,2}$/;
  for (let i = 1; i < 4; i += 1) {
    if (!b64Re.test(parts[i]) || parts[i].length % 4 !== 0) {
      throw new Error('Invalid encrypted secret envelope.');
    }
  }
  const key = keyOverride || getEncryptionKey().key;
  const iv = Buffer.from(parts[1], 'base64');
  const tag = Buffer.from(parts[2], 'base64');
  const data = Buffer.from(parts[3], 'base64');
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error('Invalid encrypted secret envelope.');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

export function generateSecureSecret(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function maskSecret(value) {
  if (!value) return '';
  const str = String(value);
  if (str.length <= 8) return '••••••••';
  return `${str.slice(0, 4)}••••${str.slice(-4)}`;
}

const SENSITIVE_KEY_RE = /(token|secret|password|authorization|cookie|credential|api[_-]?key|private[_-]?key|encrypted_)/i;

export function sanitizeMetadata(input, depth = 0) {
  if (depth > 4) return '[Truncated]';
  if (input === null || input === undefined) return input;
  if (typeof input === 'string') {
    if (input.length > 500) return `${input.slice(0, 497)}...`;
    return input
      .replace(/Bearer\s+[A-Za-z0-9._\-+/=]+/gi, 'Bearer [REDACTED]')
      .replace(/gh[pousr]_[A-Za-z0-9]{16,}/g, '[REDACTED]')
      .replace(/xox[baprs]-[A-Za-z0-9-]{10,}/g, '[REDACTED]');
  }
  if (typeof input === 'number' || typeof input === 'boolean') return input;
  if (Array.isArray(input)) {
    return input.slice(0, 25).map((item) => sanitizeMetadata(item, depth + 1));
  }
  if (typeof input === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(input)) {
      if (SENSITIVE_KEY_RE.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = sanitizeMetadata(val, depth + 1);
      }
    }
    return out;
  }
  return String(input);
}

export function getAppUrl() {
  const raw = String(process.env.APP_URL || 'http://localhost:3000').trim();
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin() {
  try {
    return new URL(getAppUrl()).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

export function getRedirectUri(callbackPath = '/auth/callback') {
  const normalizedPath = callbackPath.startsWith('/') ? callbackPath : `/${callbackPath}`;
  return `${getAppUrl()}${normalizedPath}`;
}

export function isAllowedRequestOrigin(originHeader) {
  if (!originHeader || typeof originHeader !== 'string') return false;
  const allowed = new Set([
    getExpectedOrigin(),
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]);
  return allowed.has(originHeader);
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}

function base64Url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function createPkcePair() {
  const verifier = base64Url(crypto.randomBytes(32));
  const challenge = base64Url(crypto.createHash('sha256').update(verifier, 'ascii').digest());
  return { verifier, challenge, method: 'S256' };
}

export function createOAuthState(meta = {}) {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  const pkce = meta.usePkce ? createPkcePair() : null;

  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    provider: meta.provider || '',
    organization: meta.organization || null,
    actorId: meta.actorId || null,
    redirectUri: meta.redirectUri || getRedirectUri('/auth/callback'),
    codeVerifier: pkce ? pkce.verifier : null,
    expiresAt: now + STATE_TTL_MS,
  });

  return { state, nonce, pkce };
}

/**
 * Atomically looks up and consumes a single-use OAuth state bound to the nonce cookie.
 */
export function consumeOAuthState(incomingState, cookieNonce, { requireNonce = true } = {}) {
  if (!incomingState || typeof incomingState !== 'string') {
    return { valid: false, reason: 'Missing OAuth state parameter.' };
  }
  const entry = pendingStates.get(incomingState);
  if (!entry) {
    return { valid: false, reason: 'Unknown or already-used OAuth state.' };
  }
  pendingStates.delete(incomingState);

  if (entry.expiresAt <= Date.now()) {
    return { valid: false, reason: 'OAuth state has expired. Please try connecting again.' };
  }

  if (requireNonce) {
    if (!cookieNonce || typeof cookieNonce !== 'string') {
      return { valid: false, reason: 'Missing browser-bound OAuth state cookie.' };
    }
    const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
    const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
    if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      return { valid: false, reason: 'OAuth state nonce verification failed.' };
    }
  }

  return { valid: true, entry };
}

export function clearPendingOAuthStates() {
  pendingStates.clear();
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function renderOAuthCallbackHtml(success, { provider = '', errorMessage = '' } = {}) {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS', provider }
    : { type: 'OAUTH_AUTH_ERROR', provider, error: errorMessage || 'Authorization failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const safeTitle = success ? 'Connected Successfully' : 'Connection Failed';
  const safeBody = success
    ? `Your account has been connected. This window will close automatically.`
    : `Could not complete the connection. You can close this window and try again.`;

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeTitle} — TeamFlow</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; display: flex; min-height: 100vh; align-items: center; justify-content: center; margin: 0; background: #f8fafc; color: #0f172a; }
      .card { max-width: 420px; padding: 28px; border-radius: 16px; background: #fff; border: 1px solid #e2e8f0; text-align: center; box-shadow: 0 4px 16px rgba(15, 23, 42, 0.06); }
      h1 { font-size: 18px; margin: 0 0 8px; }
      p { font-size: 14px; color: #475569; margin: 0; line-height: 1.5; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>${safeTitle}</h1>
      <p>${safeBody}</p>
    </div>
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/integrations';
        }
      })();
    </script>
  </body>
</html>`;
}

function isPrivateIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIpv6(ip) {
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
    return true;
  }
  if (lower.startsWith('::ffff:')) {
    const mapped = lower.slice(7);
    if (net.isIPv4(mapped)) return isPrivateIpv4(mapped);
  }
  return false;
}

/**
 * Validates outgoing webhook destination URLs against SSRF and unsafe schemes.
 */
export function validateSafeWebhookUrl(rawUrl, { allowHttp = false } = {}) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Destination URL is required.' };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Enter a valid URL.' };
  }

  const allowedProtocols = allowHttp ? ['https:', 'http:'] : ['https:'];
  if (!allowedProtocols.includes(parsed.protocol)) {
    return {
      valid: false,
      error: allowHttp
        ? 'Webhook URL must use https:// or http://.'
        : 'Webhook destination URL must use https://.',
    };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: 'Webhook URL must not embed credentials.' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    return { valid: false, error: 'Webhook destination cannot point to a loopback or internal host.' };
  }

  const ipType = net.isIP(host);
  if (ipType === 4 && isPrivateIpv4(host)) {
    return { valid: false, error: 'Webhook destination cannot point to a private or link-local IP address.' };
  }
  if (ipType === 6 && isPrivateIpv6(host)) {
    return { valid: false, error: 'Webhook destination cannot point to a private or loopback IPv6 address.' };
  }

  return { valid: true, url: parsed.toString(), host };
}

export function isSafeHttpUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function signWebhookPayload(secret, timestampSec, rawBody) {
  const message = `${timestampSec}.${rawBody}`;
  const signature = crypto
    .createHmac('sha256', String(secret))
    .update(message, 'utf8')
    .digest('hex');
  return `t=${timestampSec},v1=${signature}`;
}

export function verifyWebhookSignature(secret, headerValue, rawBody, maxSkewSec = WEBHOOK_TIMESTAMP_TOLERANCE_SEC) {
  if (!secret || !headerValue || typeof rawBody !== 'string') return false;
  const parts = Object.fromEntries(
    String(headerValue)
      .split(',')
      .map((pair) => pair.trim().split('='))
      .filter((pair) => pair.length === 2)
  );
  const ts = Number(parts.t);
  const provided = parts.v1;
  if (!Number.isFinite(ts) || !provided) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - ts) > maxSkewSec) return false;

  const expected = crypto
    .createHmac('sha256', String(secret))
    .update(`${ts}.${rawBody}`, 'utf8')
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(provided, 'utf8');
  return expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function verifyGitHubSignature(secret, rawBody, signatureHeader) {
  if (!secret || !signatureHeader || typeof rawBody !== 'string') return false;
  const header = String(signatureHeader).trim();
  if (!header.startsWith('sha256=')) return false;
  const expected =
    'sha256=' + crypto.createHmac('sha256', String(secret)).update(rawBody, 'utf8').digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(header, 'utf8');
  return expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function verifySlackSignature(signingSecret, timestampHeader, rawBody, signatureHeader) {
  if (!signingSecret || !timestampHeader || !signatureHeader || typeof rawBody !== 'string') {
    return false;
  }
  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - ts) > WEBHOOK_TIMESTAMP_TOLERANCE_SEC) return false;

  const baseString = `v0:${ts}:${rawBody}`;
  const expected =
    'v0=' + crypto.createHmac('sha256', String(signingSecret)).update(baseString, 'utf8').digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(String(signatureHeader).trim(), 'utf8');
  return expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function checkAndRecordReplayKey(key, ttlMs = REPLAY_TTL_MS) {
  if (!key) return { duplicate: false };
  const now = Date.now();
  for (const [k, exp] of replayCache.entries()) {
    if (exp <= now) replayCache.delete(k);
  }
  if (replayCache.has(key)) {
    return { duplicate: true };
  }
  while (replayCache.size >= MAX_REPLAY_ENTRIES) {
    const oldestKey = replayCache.keys().next().value;
    if (!oldestKey) break;
    replayCache.delete(oldestKey);
  }
  replayCache.set(key, now + ttlMs);
  return { duplicate: false };
}

export function computeBackoffMs(attemptCount) {
  const baseMs = 30 * 1000; // 30s
  const maxMs = 60 * 60 * 1000; // 1h
  return Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, attemptCount - 1)));
}
