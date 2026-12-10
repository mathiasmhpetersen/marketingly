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

export function buildUploadResponse({ sessionUrl, finalName, requestedName, folderId, mimeType }) {
  return {
    uploadSessionUrl: sessionUrl,
    finalName,
    renamed: finalName !== requestedName,
    folderId,
    howto: `curl -X PUT -H "Content-Type: ${mimeType}" --data-binary @DIN_FIL "${sessionUrl}"`,
    note: 'PUT filens bytes direkte til uploadSessionUrl (ingen Authorization-header nødvendig). Overskriver aldrig; ved navnekonflikt bruges _v2, _v3 ...',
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
