import { getUploadSession, burnUploadSession } from '../../src/store.js';
import { parseContentRange } from '../../src/lib/upload.mjs';

// Proxy for Googles resumable upload, så Claudes sky aldrig kalder googleapis.com.
// Klienten PUT'er bidder (<4,5 MB) med Content-Range hertil; vi videresender til
// Googles session-URL (gemt serverside) og relayer 308/200/201 tilbage.
// Uautentificeret med vilje: sikret af den tilfældige sessionId + 60-min TTL,
// og kan kun skrive til én forud-navngivet fil i en tilladt mappe (samme model
// som download-linket — Claudes curl kan ikke bære det hemmelige Bearer-token).

export const config = { maxDuration: 60 };

async function readRawBody(req: any): Promise<Buffer> {
  if (Buffer.isBuffer(req.body)) return req.body;
  if (req.body instanceof Uint8Array) return Buffer.from(req.body);
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
  return Buffer.concat(chunks);
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'PUT') {
    res.statusCode = 405;
    res.end('Brug PUT');
    return;
  }
  const sessionId = String(req.query?.sessionId ?? '');
  if (!sessionId) {
    res.statusCode = 400;
    res.end('Mangler sessionId');
    return;
  }

  let session;
  try {
    session = await getUploadSession(sessionId);
  } catch {
    res.statusCode = 500;
    res.end('Serverfejl');
    return;
  }
  if (!session) {
    res.statusCode = 410;
    res.end('Upload-session udløbet eller ukendt');
    return;
  }

  const contentRange: string | undefined = req.headers['content-range'];
  const parsed = parseContentRange(contentRange);
  if (!parsed) {
    res.statusCode = 400;
    res.end('Mangler eller ugyldig Content-Range');
    return;
  }
  if (parsed.total != null && Number(session.total) !== parsed.total) {
    res.statusCode = 400;
    res.end(`Content-Range total (${parsed.total}) matcher ikke sessionens størrelse (${session.total})`);
    return;
  }

  // Videresend til Googles resumable session (chunk med body, ellers statusforespørgsel).
  const body = parsed.kind === 'chunk' ? await readRawBody(req) : undefined;
  const g = await fetch(session.googleSessionUrl, {
    method: 'PUT',
    headers: { 'Content-Range': contentRange as string },
    // Buffer er en gyldig body i Node/undici; DOM-typerne kender den bare ikke.
    body: body as unknown as BodyInit | undefined,
  });

  if (g.status === 308) {
    // Delvis: fortæl klienten hvor meget Google har modtaget.
    const range = g.headers.get('range');
    res.statusCode = 308;
    if (range) res.setHeader('Range', range);
    res.end();
    return;
  }

  if (g.status === 200 || g.status === 201) {
    const file: any = await g.json().catch(() => ({}));
    await burnUploadSession(sessionId).catch(() => {});
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        ok: true,
        fileId: file.id ?? null,
        name: file.name ?? session.finalName,
        size: file.size ? Number(file.size) : Number(session.total),
      }),
    );
    return;
  }

  const text = await g.text().catch(() => '');
  res.statusCode = g.status === 404 || g.status === 410 ? 410 : 502;
  res.end(`Upload-fejl fra Drev (${g.status}): ${text.slice(0, 300)}`);
}
