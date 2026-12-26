import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  ROLE_RANK,
  evaluatePasswordStrength,
  extractAuthError,
  extractAuthFieldErrors,
  getSafeRedirectPath,
  hasAnyRole,
  isValidEmail,
  isValidUsername,
  roleAtLeast,
} from './authHelpers.js';

test('evaluatePasswordStrength scores weak through strong passwords accurately', () => {
  assert.equal(evaluatePasswordStrength('').score, 0);
  assert.equal(evaluatePasswordStrength('abc').label, 'Weak');
  assert.equal(evaluatePasswordStrength('Abcdefgh').isStrong, false);
  assert.equal(evaluatePasswordStrength('Abcdefg1').isStrong, false);
  const strong = evaluatePasswordStrength('StrongPass!1');
  assert.equal(strong.isStrong, true);
  assert.equal(strong.label, 'Strong');
  assert.equal(strong.score, 4);
});

test('email and username validators enforce expected format', () => {
  assert.equal(isValidEmail('alex@teamflow.local'), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidUsername('alex.rivera_1'), true);
  assert.equal(isValidUsername('ab'), false);
  assert.equal(isValidUsername('bad user!'), false);
});

test('7-role RBAC hierarchy evaluates correctly', () => {
  assert.ok(ROLE_RANK.super_admin > ROLE_RANK.organization_owner);
  assert.ok(ROLE_RANK.organization_owner > ROLE_RANK.organization_admin);
  assert.ok(ROLE_RANK.organization_admin > ROLE_RANK.manager);
  assert.equal(ROLE_RANK.manager, ROLE_RANK.project_manager);
  assert.ok(ROLE_RANK.manager > ROLE_RANK.team_leader);
  assert.ok(ROLE_RANK.team_leader > ROLE_RANK.employee);
  assert.ok(ROLE_RANK.employee > ROLE_RANK.guest);

  assert.equal(roleAtLeast('organization_owner', 'organization_admin'), true);
  assert.equal(roleAtLeast('employee', 'manager'), false);
  assert.equal(hasAnyRole('team_leader', ['team_leader', 'manager']), true);
  assert.equal(hasAnyRole('guest', ['employee', 'manager']), false);
});

test('getSafeRedirectPath blocks open redirects and auth loops', () => {
  assert.equal(getSafeRedirectPath('/projects/12'), '/projects/12');
  assert.equal(getSafeRedirectPath('//evil.example.com'), '/');
  assert.equal(getSafeRedirectPath('https://evil.example.com'), '/');
  assert.equal(getSafeRedirectPath('javascript:alert(1)'), '/');
  assert.equal(getSafeRedirectPath('/\\evil.com'), '/');
  assert.equal(getSafeRedirectPath('/login'), '/');
  assert.equal(getSafeRedirectPath('/signup?ref=x'), '/');
  assert.equal(getSafeRedirectPath('/reset-password?token=abc'), '/');
});

test('authService and AuthContext never store tokens in localStorage or sessionStorage', () => {
  const authServiceSrc = fs.readFileSync(
    path.resolve('src/services/authService.js'),
    'utf8'
  );
  const authContextSrc = fs.readFileSync(
    path.resolve('src/context/AuthContext.jsx'),
    'utf8'
  );
  assert.doesNotMatch(authServiceSrc, /localStorage\.(set|get)Item/);
  assert.doesNotMatch(authServiceSrc, /sessionStorage\.(set|get)Item/);
  assert.doesNotMatch(authContextSrc, /localStorage\.(set|get)Item/);
  assert.doesNotMatch(authContextSrc, /sessionStorage\.(set|get)Item/);
});

test('extractAuthError and extractAuthFieldErrors surface DRF validation messages', () => {
  const nonFieldErr = {
    response: {
      data: {
        non_field_errors: ['This password is too short. It must contain at least 8 characters.'],
      },
    },
  };
  assert.equal(
    extractAuthError(nonFieldErr, 'Could not create your account.'),
    'This password is too short. It must contain at least 8 characters.'
  );
  assert.deepEqual(extractAuthFieldErrors(nonFieldErr), {});

  const fieldErr = {
    response: {
      data: {
        email: ['This email address is already registered.'],
        password: ['This password is too common.'],
      },
    },
  };
  assert.equal(
    extractAuthError(fieldErr, 'Could not create your account.'),
    'This email address is already registered.'
  );
  assert.deepEqual(extractAuthFieldErrors(fieldErr), {
    email: 'This email address is already registered.',
    password: 'This password is too common.',
  });

  const wrappedErr = {
    response: {
      data: {
        message: 'Please correct the highlighted registration fields.',
        errors: { username: ['This username is already taken.'] },
      },
    },
  };
  assert.equal(
    extractAuthError(wrappedErr, 'fallback'),
    'Please correct the highlighted registration fields.'
  );
  assert.deepEqual(extractAuthFieldErrors(wrappedErr), {
    username: 'This username is already taken.',
  });

  assert.equal(evaluatePasswordStrength('Dummy@123').isStrong, true);
});
