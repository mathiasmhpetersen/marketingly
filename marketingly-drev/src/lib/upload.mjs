// Parser Content-Range til Googles resumable upload-protokol.
//   "bytes <start>-<end>/<total>" -> { kind:'chunk', start, end, total }
//   "bytes <start>-<end>/*"       -> { kind:'chunk', start, end, total:null }
//   "bytes */<total>"             -> { kind:'probe', total }  (statusforespørgsel/genoptag)
// Ugyldigt/manglende -> null
export function parseContentRange(header) {
  if (!header) return null;
  const s = String(header).trim();

  let m = /^bytes \*\/(\d+)$/.exec(s);
  if (m) return { kind: 'probe', start: null, end: null, total: Number(m[1]) };

  m = /^bytes (\d+)-(\d+)\/(\d+|\*)$/.exec(s);
  if (m) {
    const start = Number(m[1]);
    const end = Number(m[2]);
    if (end < start) return null;
    return { kind: 'chunk', start, end, total: m[3] === '*' ? null : Number(m[3]) };
  }
  return null;
}
