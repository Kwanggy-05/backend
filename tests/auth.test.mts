import { test, expect } from 'bun:test';

import { parseCookie } from '../src/modules/auth/cookie';
import { generateTempPassword, hashPassword, verifyPassword } from '../src/modules/auth/password';

test('verifyPassword accepts matching password and rejects wrong or disabled', () => {
  const stored = hashPassword('secret');
  expect(verifyPassword('secret', stored)).toBe(true);
  expect(verifyPassword('wrong', stored)).toBe(false);
  expect(verifyPassword('x', '!disabled')).toBe(false);
});

test('generateTempPassword returns Mc- prefixed 12 hex chars', () => {
  expect(generateTempPassword()).toMatch(/^Mc-[0-9a-f]{12}$/);
});

test('parseCookie extracts named cookie or returns null', () => {
  expect(parseCookie('a=1; mc_session=abc123; b=2', 'mc_session')).toBe('abc123');
  expect(parseCookie(null, 'mc_session')).toBeNull();
  expect(parseCookie('other=1', 'mc_session')).toBeNull();
});
