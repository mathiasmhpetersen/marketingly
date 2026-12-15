// Rene byggere af værktøjssvar. De modtager KUN sikre felter — aldrig tokens —
// så et svar kan pr. konstruktion ikke lække refresh-/access-tokens.

function toNum(v) {
  return v !== undefined && v !== null ? Number(v) : null;
}

export function buildFindItem(f, path) {
  return {
    id: f.id,
    name: f.name,
    size: toNum(f.size),
    mimeType: f.mimeType,
    modifiedTime: f.modifiedTime ?? null,
    path,
  };
}

export function buildHentLinkResponse({ url, name, size, mimeType, ttl }) {
  return {
    url,
    name,
    size: toNum(size),
    mimeType,
    expiresInSeconds: ttl,
    note: 'Engangslink: gyldigt i 15 min, understøtter Range/resume, brændes efter fuld levering. Kræver ingen token.',
  };
}

export function buildUploadResponse({ uploadUrl, chunkSize, total, finalName, requestedName, folderId }) {
  return {
    uploadUrl,
    chunkSize,
    total: total != null ? Number(total) : null,
    finalName,
    renamed: finalName !== requestedName,
    folderId,
    howto:
      `Upload filen i bidder á ${chunkSize} bytes med PUT til uploadUrl. ` +
      `Hver bid: -H "Content-Type: application/octet-stream" -H "Content-Range: bytes <start>-<slut>/${total}" --data-binary @<bid>. ` +
      `Svar 308 = fortsæt (Range viser modtaget bytes), 200 = færdig (returnerer fileId). ` +
      `Genoptag efter afbrud: PUT med "Content-Range: bytes */${total}" og tom body. ` +
      `Kald ALDRIG googleapis.com direkte — kun uploadUrl på bro-domænet.`,
    note: 'Al trafik går via broen; Google-session-URL\'en forlader aldrig serveren. Overskriver aldrig (_v2, _v3 ...). Session udløber efter 60 min.',
  };
}

export function buildTjekResponse(meta, path) {
  return {
    id: meta.id,
    name: meta.name,
    size: toNum(meta.size),
    mimeType: meta.mimeType,
    webViewLink: meta.webViewLink ?? null,
    md5Checksum: meta.md5Checksum ?? null,
    path,
    inAllowedFolder: true,
  };
}
