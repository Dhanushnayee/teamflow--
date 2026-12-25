import crypto from 'crypto';

const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
const DIGITS_RE = /^\d+$/;
const ALLOWED_PURPOSES = new Set(['email_verification', 'login_verification', 'password_reset']);

// Ephemeral in-memory fallback key if JWT_SECRET_KEY is not set in preview.
const EPHEMERAL_OTP_SECRET = crypto.randomBytes(32);

function getOtpHmacKey() {
  const configured = String(process.env.JWT_SECRET_KEY || '').trim();
  return configured ? Buffer.from(configured, 'utf8') : EPHEMERAL_OTP_SECRET;
}

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

function safeEqualString(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateSecureOtp(length = 6) {
  const size = Math.max(4, Math.min(Number(length) || 6, 10));
  let out = '';
  for (let i = 0; i < size; i += 1) {
    out += String(crypto.randomInt(0, 10));
  }
  return out;
}

export function hashOtp(code, salt, { email, purpose = 'email_verification' }) {
  const key = getOtpHmacKey();
  const payload = `${String(purpose).trim().toLowerCase()}:${normalizeEmail(email)}:${salt}:${String(code).trim()}`;
  return crypto.createHmac('sha256', key).update(payload).digest('hex');
}

export function isUnlimitedOtpResendAllowed(email, env = process.env) {
  const nodeEnv = String(env.NODE_ENV || 'development').trim().toLowerCase();
  const isDebug = String(env.DJANGO_DEBUG || '').trim().toLowerCase() === 'true';
  const flagOn = String(env.TEST_OTP_UNLIMITED_RESEND || 'false').trim().toLowerCase() === 'true';
  const designated = normalizeEmail(env.TEST_OTP_EMAIL || '');
  const candidate = normalizeEmail(email);

  if (nodeEnv === 'production') return false;
  if (!(isDebug || nodeEnv === 'development' || nodeEnv === 'testing')) return false;
  if (!flagOn || !designated || !candidate) return false;
  return safeEqualString(candidate, designated);
}

function getOtpConfig(env = process.env) {
  const nodeEnv = String(env.NODE_ENV || 'development').trim().toLowerCase();
  const expiryMinutes = Math.max(1, Math.min(Number(env.OTP_EXPIRY_MINUTES) || 10, 60));
  const length = Math.max(4, Math.min(Number(env.OTP_LENGTH) || 6, 10));
  const maxAttempts = Math.max(1, Math.min(Number(env.OTP_MAX_VERIFY_ATTEMPTS) || 5, 10));
  const rawCooldown = Number(env.OTP_RESEND_COOLDOWN_SECONDS);
  const cooldownSeconds =
    nodeEnv === 'production'
      ? Math.max(30, Number.isFinite(rawCooldown) ? rawCooldown : 60)
      : Math.max(0, Number.isFinite(rawCooldown) ? rawCooldown : 60);
  const rawMaxHour = Number(env.OTP_MAX_RESENDS_PER_HOUR);
  const maxPerHour = Math.max(1, Math.min(Number.isFinite(rawMaxHour) ? rawMaxHour : 5, 20));
  return { expiryMinutes, length, maxAttempts, cooldownSeconds, maxPerHour };
}

/**
 * Attempt real delivery through Resend if RESEND_API_KEY is configured server-side.
 * Never claims delivery success without provider confirmation ID.
 */
async function deliverOtpViaConfiguredProvider({ toEmail, otpCode, ttlMinutes, purpose }) {
  const apiKey = String(process.env.RESEND_API_KEY || '').trim();
  const apiUrl = String(process.env.RESEND_API_URL || 'https://api.resend.com/emails').trim();
  const fromEmail = String(process.env.DEFAULT_FROM_EMAIL || 'no-reply@teamflow.local').trim();

  if (!apiKey || !apiUrl.startsWith('https://')) {
    return {
      success: false,
      provider: 'resend',
      error_code: 'email_provider_not_configured',
      error_message:
        'Live email provider credentials (RESEND_API_KEY / Gmail SMTP) are not configured in this preview server.',
    };
  }

  try {
    const resp = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject: 'Your TeamFlow verification code',
        text: `Your TeamFlow verification code for ${purpose.replace('_', ' ')} is: ${otpCode}\n\nThis code expires in ${ttlMinutes} minutes and can be used once.`,
      }),
    });
    const data = await resp.json().catch(() => ({}));
    if (resp.ok && data?.id) {
      return {
        success: true,
        provider: 'resend',
        message_id: String(data.id),
      };
    }
    return {
      success: false,
      provider: 'resend',
      http_status: resp.status,
      error_code: `resend_http_${resp.status}`,
      error_message: 'Resend rejected the email delivery request.',
    };
  } catch {
    return {
      success: false,
      provider: 'resend',
      error_code: 'resend_network_error',
      error_message: 'Unable to reach Resend email service.',
    };
  }
}

export function createOtpService({ deliverEmail = deliverOtpViaConfiguredProvider } = {}) {
  const challenges = [];
  const deliveryLogs = [];
  let nextId = 1;

  function pruneOld() {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    while (challenges.length && challenges[0].created_at_ms < cutoff) {
      challenges.shift();
    }
  }

  async function issue({ email: emailInput, purpose: purposeInput = 'email_verification', ipAddress = '' }) {
    pruneOld();
    const email = normalizeEmail(emailInput);
    const purpose = ALLOWED_PURPOSES.has(String(purposeInput || '').trim().toLowerCase())
      ? String(purposeInput).trim().toLowerCase()
      : 'email_verification';

    if (!email || email.length > 254 || !EMAIL_RE.test(email) || /[\r\n\0]/.test(String(emailInput || ''))) {
      return {
        http_status: 400,
        body: {
          issued: false,
          error_code: 'invalid_email',
          message: 'Please provide a valid email address.',
        },
      };
    }

    const cfg = getOtpConfig();
    const isTestBypass = isUnlimitedOtpResendAllowed(email);
    const nowMs = Date.now();
    const oneHourAgo = nowMs - 60 * 60 * 1000;

    if (!isTestBypass) {
      const recent = challenges.filter(
        (c) => c.email === email && c.purpose === purpose && c.created_at_ms >= oneHourAgo
      );
      if (recent.length) {
        const latest = recent[recent.length - 1];
        const elapsedSec = (nowMs - latest.created_at_ms) / 1000;
        if (cfg.cooldownSeconds > 0 && elapsedSec < cfg.cooldownSeconds) {
          const wait = Math.max(1, Math.ceil(cfg.cooldownSeconds - elapsedSec));
          return {
            http_status: 429,
            body: {
              issued: false,
              error_code: 'otp_resend_cooldown',
              retry_after_seconds: wait,
              message: `Please wait ${wait}s before requesting another code.`,
            },
          };
        }
        if (recent.length >= cfg.maxPerHour) {
          const oldest = recent[0];
          const wait = Math.max(1, Math.ceil(3600 - (nowMs - oldest.created_at_ms) / 1000));
          return {
            http_status: 429,
            body: {
              issued: false,
              error_code: 'otp_hourly_limit_exceeded',
              retry_after_seconds: wait,
              message: 'Too many verification codes requested. Please try again later.',
            },
          };
        }
      }
    }

    const otpCode = generateSecureOtp(cfg.length);
    const salt = crypto.randomBytes(16).toString('hex');
    const codeHash = hashOtp(otpCode, salt, { email, purpose });

    const delivery = await deliverEmail({
      toEmail: email,
      otpCode,
      ttlMinutes: cfg.expiryMinutes,
      purpose,
    });

    const deliveryRecord = {
      id: deliveryLogs.length + 1,
      recipient_email: email,
      provider: delivery.provider || '',
      status: delivery.success ? 'sent' : 'failed',
      provider_message_id: delivery.success ? delivery.message_id || '' : '',
      error_code: delivery.success ? '' : delivery.error_code || 'delivery_failed',
      created_at: new Date(nowMs).toISOString(),
    };
    deliveryLogs.push(deliveryRecord);

    if (!delivery.success) {
      return {
        http_status: 502,
        body: {
          issued: false,
          error_code: delivery.error_code || 'email_delivery_failed',
          provider: delivery.provider || '',
          delivery_id: deliveryRecord.id,
          retry_after_seconds: isTestBypass ? 0 : 0,
          message:
            delivery.error_message ||
            'Could not deliver the verification code right now. Please configure email provider credentials.',
        },
      };
    }

    // Invalidate all earlier active OTPs only after successful delivery
    let invalidatedCount = 0;
    for (const prev of challenges) {
      if (prev.email === email && prev.purpose === purpose && !prev.consumed_at && !prev.invalidated_at) {
        prev.invalidated_at = nowMs;
        invalidatedCount += 1;
      }
    }

    const record = {
      id: nextId++,
      email,
      purpose,
      code_hash: codeHash,
      salt,
      expires_at: nowMs + cfg.expiryMinutes * 60 * 1000,
      consumed_at: null,
      invalidated_at: null,
      failed_attempts: 0,
      max_attempts: cfg.maxAttempts,
      delivery_id: deliveryRecord.id,
      is_test_bypass: isTestBypass,
      request_ip: String(ipAddress || '').slice(0, 64),
      created_at_ms: nowMs,
    };
    challenges.push(record);

    return {
      http_status: 200,
      body: {
        issued: true,
        message: 'A fresh verification code has been sent to your email address.',
        expires_in_seconds: cfg.expiryMinutes * 60,
        retry_after_seconds: isTestBypass ? 0 : cfg.cooldownSeconds,
        delivery_id: deliveryRecord.id,
        provider: delivery.provider || '',
        invalidated_previous_count: invalidatedCount,
        test_unlimited_active: isTestBypass,
      },
    };
  }

  function verify({ email: emailInput, code: codeInput, purpose: purposeInput = 'email_verification' }) {
    const email = normalizeEmail(emailInput);
    const purpose = ALLOWED_PURPOSES.has(String(purposeInput || '').trim().toLowerCase())
      ? String(purposeInput).trim().toLowerCase()
      : 'email_verification';
    const cleanCode = String(codeInput || '').trim();

    if (!email || !EMAIL_RE.test(email)) {
      return {
        http_status: 400,
        body: { verified: false, error_code: 'invalid_email', message: 'Invalid email address.' },
      };
    }
    if (!cleanCode || !DIGITS_RE.test(cleanCode)) {
      return {
        http_status: 400,
        body: { verified: false, error_code: 'invalid_otp_format', message: 'Enter a valid numeric verification code.' },
      };
    }

    let latest = null;
    for (let i = challenges.length - 1; i >= 0; i -= 1) {
      if (challenges[i].email === email && challenges[i].purpose === purpose) {
        latest = challenges[i];
        break;
      }
    }

    const nowMs = Date.now();
    if (!latest) {
      return {
        http_status: 400,
        body: { verified: false, error_code: 'otp_not_found', message: 'Invalid or expired verification code.' },
      };
    }
    if (latest.consumed_at) {
      return {
        http_status: 400,
        body: {
          verified: false,
          error_code: 'otp_already_used',
          message: 'This verification code has already been used. Request a new code.',
        },
      };
    }
    if (latest.invalidated_at) {
      return {
        http_status: 400,
        body: {
          verified: false,
          error_code: 'otp_invalidated',
          message: 'This verification code is no longer valid. Please use the latest code sent.',
        },
      };
    }
    if (latest.expires_at <= nowMs) {
      return {
        http_status: 400,
        body: {
          verified: false,
          error_code: 'otp_expired',
          message: 'This verification code has expired. Please request a new code.',
        },
      };
    }
    if (latest.failed_attempts >= latest.max_attempts) {
      latest.invalidated_at = nowMs;
      return {
        http_status: 429,
        body: {
          verified: false,
          error_code: 'otp_attempts_exceeded',
          message: 'Too many incorrect attempts. Request a new verification code.',
        },
      };
    }

    const computed = hashOtp(cleanCode, latest.salt, { email, purpose });
    if (!safeEqualString(computed, latest.code_hash)) {
      latest.failed_attempts += 1;
      if (latest.failed_attempts >= latest.max_attempts) {
        latest.invalidated_at = nowMs;
      }
      const remaining = Math.max(0, latest.max_attempts - latest.failed_attempts);
      return {
        http_status: 400,
        body: {
          verified: false,
          error_code: 'otp_mismatch',
          remaining_attempts: remaining,
          message: `Incorrect verification code.${remaining ? ` ${remaining} attempt(s) remaining.` : ' Please request a new code.'}`,
        },
      };
    }

    latest.consumed_at = nowMs;
    return {
      http_status: 200,
      body: {
        verified: true,
        message: 'Verification code accepted. Your email address is now verified.',
        email,
        purpose,
      },
    };
  }

  return { issue, verify, _deliveryLogs: deliveryLogs };
}
