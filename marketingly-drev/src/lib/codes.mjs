import { randomBytes } from 'node:crypto';

// 32 tilfældige bytes => URL-sikker engangskode (~43 tegn).
export function newCode() {
  return randomBytes(32).toString('base64url');
}
