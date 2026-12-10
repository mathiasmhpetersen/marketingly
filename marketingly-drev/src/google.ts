import { config } from './config.js';

// Access-token caches i hukommelsen indtil kort før udløb.
let cached: { token: string; exp: number } | null = null;

export async function getAccessToken(): Promise<string> {
  if (cached && Date.now() < cached.exp - 60_000) return cached.token;
  const g = config.google();
  const body = new URLSearchParams({
    client_id: g.clientId,
    client_secret: g.clientSecret,
    refresh_token: g.refreshToken,
    grant_type: 'refresh_token',
  });
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!r.ok) throw new Error(`Google token-refresh fejlede: ${r.status}`);
  const j: any = await r.json();
  cached = { token: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return cached.token;
}

const BASE = 'https://www.googleapis.com';

async function authed(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  return fetch(`${BASE}${path}`, { ...init, headers });
}

export interface DriveMeta {
  id: string;
  name: string;
  parents?: string[];
  size?: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
  md5Checksum?: string;
}

export async function getMeta(id: string, fields: string): Promise<DriveMeta | null> {
  const r = await authed(
    `/drive/v3/files/${encodeURIComponent(id)}?fields=${encodeURIComponent(fields)}&supportsAllDrives=true`,
  );
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`getMeta(${id}): ${r.status}`);
  return (await r.json()) as DriveMeta;
}

// Til allowlist-tjekket: kun parents.
export async function fetchParents(id: string): Promise<string[]> {
  const meta = await getMeta(id, 'id,parents');
  return meta?.parents ?? [];
}

export async function listFiles(
  q: string,
  fields = 'files(id,name,size,mimeType,modifiedTime,parents)',
): Promise<DriveMeta[]> {
  const out: DriveMeta[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      q,
      fields: `nextPageToken,${fields}`,
      pageSize: '100',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
      corpora: 'user',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const r = await authed(`/drive/v3/files?${params.toString()}`);
    if (!r.ok) throw new Error(`listFiles: ${r.status} ${await r.text()}`);
    const j: any = await r.json();
    out.push(...((j.files ?? []) as DriveMeta[]));
    pageToken = j.nextPageToken;
  } while (pageToken && out.length < 1000);
  return out;
}

// Streamer filens bytes fra Drev. Videresender evt. Range-header.
export async function downloadFromDrive(id: string, range?: string): Promise<Response> {
  const token = await getAccessToken();
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (range) headers['Range'] = range;
  return fetch(
    `${BASE}/drive/v3/files/${encodeURIComponent(id)}?alt=media&supportsAllDrives=true`,
    { headers },
  );
}

// Opretter en resumable upload-session og returnerer session-URL'en (Location).
// Session-URL'en er en engangs-capability der IKKE indeholder noget token.
export async function createResumableSession(
  name: string,
  parents: string[],
  mimeType: string,
  size: number,
): Promise<string> {
  const token = await getAccessToken();
  const r = await fetch(
    `${BASE}/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,name,parents`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': mimeType,
        'X-Upload-Content-Length': String(size),
      },
      body: JSON.stringify({ name, parents }),
    },
  );
  if (!r.ok) throw new Error(`Kunne ikke oprette upload-session: ${r.status} ${await r.text()}`);
  const location = r.headers.get('location');
  if (!location) throw new Error('Google returnerede ingen upload-session-URL');
  return location;
}
