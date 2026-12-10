import { lookupCode, burnCode } from '../../src/store.js';
import { getMeta, downloadFromDrive } from '../../src/google.js';
import { rangeIsFull } from '../../src/lib/range.mjs';

// Uden autentificering med vilje: linket er sikret af den tilfældige engangskode,
// 15-min TTL og at allowlisten blev tjekket da linket blev udstedt. Samme model
// som Dropbox-connectorens midlertidige links.

function safeFilename(name: string): string {
  return name.replace(/["\\\r\n]/g, '_');
}

export default async function handler(req: any, res: any) {
  const code = String(req.query?.code ?? '');
  if (!code) {
    res.statusCode = 400;
    res.end('Mangler kode');
    return;
  }

  let fileId: string | null;
  try {
    fileId = await lookupCode(code);
  } catch {
    res.statusCode = 500;
    res.end('Serverfejl');
    return;
  }
  if (!fileId) {
    res.statusCode = 410;
    res.end('Linket er udløbet eller allerede brugt');
    return;
  }

  const range: string | undefined = req.headers['range'];
  const meta = await getMeta(fileId, 'id,name,size,mimeType');
  const size = meta?.size ? Number(meta.size) : null;

  const driveResp = await downloadFromDrive(fileId, range);
  if (driveResp.status !== 200 && driveResp.status !== 206) {
    res.statusCode = driveResp.status === 404 ? 404 : 502;
    res.end('Kunne ikke hente filen fra Drev');
    return;
  }

  res.statusCode = driveResp.status; // 200 eller 206
  const ct = driveResp.headers.get('content-type');
  if (ct) res.setHeader('Content-Type', ct);
  const cl = driveResp.headers.get('content-length');
  if (cl) res.setHeader('Content-Length', cl);
  const cr = driveResp.headers.get('content-range');
  if (cr) res.setHeader('Content-Range', cr);
  res.setHeader('Accept-Ranges', 'bytes');
  if (meta?.name) {
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename(meta.name)}"`);
  }

  const body = driveResp.body;
  if (!body) {
    res.end();
    return;
  }

  const reader = body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && !res.write(Buffer.from(value))) {
        // backpressure: vent til buffer er tømt
        await new Promise<void>((resolve) => res.once('drain', resolve));
      }
    }
    res.end();
    // Brænd koden når hele filen er leveret (fuld levering).
    if (size != null && rangeIsFull(range, size)) {
      try {
        await burnCode(code);
      } catch {
        /* ignorér — TTL rydder op alligevel */
      }
    }
  } catch {
    try {
      res.end();
    } catch {
      /* noop */
    }
  }
}
