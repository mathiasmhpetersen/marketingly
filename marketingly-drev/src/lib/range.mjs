// Range-hjælpere til streaming-downloads.

/**
 * Parser en enkelt "bytes=start-end". Returnerer {start, end} (null = udeladt)
 * eller null ved multi-range/ugyldigt input.
 */
export function parseRange(header) {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
  if (!m) return null; // multi-range eller ugyldigt
  const [, startStr, endStr] = m;
  if (startStr === '' && endStr === '') return null;
  return {
    start: startStr === '' ? null : Number(startStr),
    end: endStr === '' ? null : Number(endStr),
  };
}

/**
 * Dækker denne forespørgsel den sidste byte (dvs. en "fuld" levering)?
 * Bruges til at brænde engangskoden efter komplet download.
 */
export function rangeIsFull(header, size) {
  if (!header) return true; // ingen Range => hele filen
  const r = parseRange(header);
  if (!r) return false; // multi-range/ukendt => behandl som delvis
  if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0) return false;
  if (r.start === null && r.end !== null) return true; // bytes=-N (sidste N bytes) rammer EOF
  if (r.end === null) return r.start === 0; // bytes=START- ; fuld kun fra 0
  return r.end >= size - 1;
}
