import { config } from './config.js';
import { newCode } from './lib/codes.mjs';

// Upstash Redis via REST — serverless-venligt, atomart, med TTL.
async function redis(cmd: (string | number)[]): Promise<any> {
  const { url, token } = config.redis();
  const r = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
  });
  if (!r.ok) throw new Error(`Redis-fejl: ${r.status}`);
  const j: any = await r.json();
  return j.result;
}

export async function createOneTimeCode(fileId: string, ttlSeconds: number): Promise<string> {
  const code = newCode();
  await redis(['SET', `dl:${code}`, fileId, 'EX', ttlSeconds]);
  return code;
}

export async function lookupCode(code: string): Promise<string | null> {
  return (await redis(['GET', `dl:${code}`])) ?? null;
}

export async function burnCode(code: string): Promise<void> {
  await redis(['DEL', `dl:${code}`]);
}
