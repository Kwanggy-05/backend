import crypto from 'node:crypto';

import { AppError } from '../../shared/errors';

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string | null | undefined) {
  if (!password || !stored || stored.startsWith('!')) return false;
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  try {
    const calculated = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, 'hex');
    if (calculated.length !== expected.length) return false;
    return crypto.timingSafeEqual(calculated, expected);
  } catch {
    return false;
  }
}

export function generateTempPassword() {
  return `Mc-${crypto.randomBytes(6).toString('hex')}`;
}

export function assertStrongPassword(password: string) {
  if (password.length < 8) throw new AppError('รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร');
  if (![/[A-Z]/, /[a-z]/, /[0-9]/, /[^A-Za-z0-9]/].every((needed) => needed.test(password))) {
    throw new AppError('รหัสผ่านต้องประกอบด้วย A-Z, a-z, ตัวเลข และอักขระพิเศษ');
  }
}
