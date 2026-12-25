import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createOtpService,
  generateSecureOtp,
  hashOtp,
  isUnlimitedOtpResendAllowed,
} from './otpService.js';

const TEST_EMAIL = 'dummy280805@gmail.com';

test('CSPRNG OTP generation and salted HMAC hashing', () => {
  const codes = new Set(Array.from({ length: 20 }, () => generateSecureOtp(6)));
  assert.ok(codes.size >= 15);
  for (const c of codes) assert.match(c, /^\d{6}$/);
  const h1 = hashOtp('123456', 'salt1', { email: TEST_EMAIL });
  const h2 = hashOtp('123456', 'salt2', { email: TEST_EMAIL });
  assert.notEqual(h1, h2);
});

test('unlimited OTP resend strictly gated to dev/test + exact TEST_OTP_EMAIL', () => {
  assert.equal(
    isUnlimitedOtpResendAllowed(TEST_EMAIL, {
      NODE_ENV: 'development',
      TEST_OTP_UNLIMITED_RESEND: 'true',
      TEST_OTP_EMAIL: TEST_EMAIL,
    }),
    true
  );
  assert.equal(
    isUnlimitedOtpResendAllowed(TEST_EMAIL.toUpperCase(), {
      NODE_ENV: 'testing',
      TEST_OTP_UNLIMITED_RESEND: 'true',
      TEST_OTP_EMAIL: TEST_EMAIL,
    }),
    true
  );
  // Production MUST always return false
  assert.equal(
    isUnlimitedOtpResendAllowed(TEST_EMAIL, {
      NODE_ENV: 'production',
      DJANGO_DEBUG: 'true',
      TEST_OTP_UNLIMITED_RESEND: 'true',
      TEST_OTP_EMAIL: TEST_EMAIL,
    }),
    false
  );
  // Arbitrary email MUST always return false
  assert.equal(
    isUnlimitedOtpResendAllowed('someoneelse@gmail.com', {
      NODE_ENV: 'development',
      TEST_OTP_UNLIMITED_RESEND: 'true',
      TEST_OTP_EMAIL: TEST_EMAIL,
    }),
    false
  );
});

test('10 consecutive OTP requests succeed for TEST_OTP_EMAIL, invalidate previous, enforce single-use', async () => {
  const prevEnv = {
    NODE_ENV: process.env.NODE_ENV,
    TEST_OTP_EMAIL: process.env.TEST_OTP_EMAIL,
    TEST_OTP_UNLIMITED_RESEND: process.env.TEST_OTP_UNLIMITED_RESEND,
  };
  process.env.NODE_ENV = 'testing';
  process.env.TEST_OTP_EMAIL = TEST_EMAIL;
  process.env.TEST_OTP_UNLIMITED_RESEND = 'true';

  try {
    const captured = [];
    const svc = createOtpService({
      deliverEmail: async ({ otpCode }) => {
        captured.push(otpCode);
        return { success: true, provider: 'resend', message_id: `em_${captured.length}` };
      },
    });

    for (let i = 0; i < 10; i += 1) {
      const res = await svc.issue({ email: TEST_EMAIL });
      assert.equal(res.http_status, 200);
      assert.equal(res.body.issued, true);
      assert.equal(res.body.retry_after_seconds, 0);
      assert.equal(res.body.otp, undefined);
      assert.equal(res.body.code, undefined);
    }

    assert.equal(captured.length, 10);
    assert.equal(svc._deliveryLogs.length, 10);

    // Previous OTP rejected if distinct from latest
    if (captured[0] !== captured[9]) {
      const oldCheck = svc.verify({ email: TEST_EMAIL, code: captured[0] });
      assert.equal(oldCheck.http_status, 400);
      assert.equal(oldCheck.body.verified, false);
    }

    // Latest OTP accepted
    const okCheck = svc.verify({ email: TEST_EMAIL, code: captured[9] });
    assert.equal(okCheck.http_status, 200);
    assert.equal(okCheck.body.verified, true);

    // Reuse rejected (single-use)
    const reuseCheck = svc.verify({ email: TEST_EMAIL, code: captured[9] });
    assert.equal(reuseCheck.http_status, 400);
    assert.equal(reuseCheck.body.error_code, 'otp_already_used');
  } finally {
    Object.assign(process.env, prevEnv);
  }
});

test('non-test email retains cooldown protection even in development', async () => {
  const prevEnv = {
    NODE_ENV: process.env.NODE_ENV,
    TEST_OTP_EMAIL: process.env.TEST_OTP_EMAIL,
    TEST_OTP_UNLIMITED_RESEND: process.env.TEST_OTP_UNLIMITED_RESEND,
  };
  process.env.NODE_ENV = 'development';
  process.env.TEST_OTP_EMAIL = TEST_EMAIL;
  process.env.TEST_OTP_UNLIMITED_RESEND = 'true';

  try {
    const svc = createOtpService({
      deliverEmail: async () => ({ success: true, provider: 'resend', message_id: 'em_normal' }),
    });
    const first = await svc.issue({ email: 'regular@example.com' });
    assert.equal(first.http_status, 200);
    assert.ok(first.body.retry_after_seconds > 0);
    const second = await svc.issue({ email: 'regular@example.com' });
    assert.equal(second.http_status, 429);
    assert.equal(second.body.error_code, 'otp_resend_cooldown');
  } finally {
    Object.assign(process.env, prevEnv);
  }
});

test('provider failure returns 502 and never marks delivery as sent', async () => {
  const svc = createOtpService({
    deliverEmail: async () => ({
      success: false,
      provider: 'resend',
      error_code: 'resend_http_503',
      error_message: 'Provider unavailable',
    }),
  });
  const res = await svc.issue({ email: TEST_EMAIL });
  assert.equal(res.http_status, 502);
  assert.equal(res.body.issued, false);
  assert.equal(svc._deliveryLogs[0].status, 'failed');
});
