import { timingSafeEqual } from 'node:crypto';

/**
 * Konstant-tid-sammenligning af Bearer-token mod den forventede værdi.
 */
export function checkBearer(authHeader, expected) {
  if (!authHeader || !expected) return false;
  const m = /^Bearer\s+(.+)$/i.exec(String(authHeader).trim());
  if (!m) return false;
  const a = Buffer.from(m[1]);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
