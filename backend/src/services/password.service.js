import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';

export const BCRYPT_HASH_REGEX = /^\$2[aby]\$(1[0-9]|[2-9][0-9])\$.{53}$/;

export function isSecureHash(value) {
  return typeof value === 'string' && BCRYPT_HASH_REGEX.test(value);
}

export function validatePasswordStrength(plain) {
  if (typeof plain !== 'string' || plain.length < 8) {
    return {
      valid: false,
      message: 'La contraseña debe tener al menos 8 caracteres.',
    };
  }
  return { valid: true };
}

export async function hashPassword(plain) {
  const check = validatePasswordStrength(plain);
  if (!check.valid) {
    const err = new Error(check.message);
    err.status = 400;
    throw err;
  }
  const rounds = Math.max(12, env.bcryptRounds || 12);
  return bcrypt.hash(plain, rounds);
}

export async function verifyPassword(plain, hash) {
  if (!plain || !isSecureHash(hash)) {
    return false;
  }
  return bcrypt.compare(String(plain), hash);
}
