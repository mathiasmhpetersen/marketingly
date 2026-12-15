function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Mangler miljøvariabel: ${name}`);
  return v;
}

// Prøver flere navne i rækkefølge (fx Vercels Upstash-integration bruger KV_REST_API_*).
function reqAny(names: string[]): string {
  for (const n of names) {
    const v = process.env[n];
    if (v) return v;
  }
  throw new Error(`Mangler miljøvariabel: en af ${names.join(', ')}`);
}

export const LINK_TTL_SECONDS = 15 * 60;
export const UPLOAD_TTL_SECONDS = 60 * 60;
// 4 MiB: multiplum af 256 KB (Google-krav) og under Vercels 4,5 MB request-body-grænse.
export const UPLOAD_CHUNK_SIZE = 4 * 1024 * 1024;

export const config = {
  connectorToken: () => req('CLAUDE_CONNECTOR_TOKEN'),
  google: () => ({
    clientId: req('GOOGLE_CLIENT_ID'),
    clientSecret: req('GOOGLE_CLIENT_SECRET'),
    refreshToken: req('GOOGLE_REFRESH_TOKEN'),
  }),
  allowedFolderIds: () =>
    req('ALLOWED_FOLDER_IDS')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  bridgeBaseUrl: () => req('BRIDGE_BASE_URL').replace(/\/+$/, ''),
  redis: () => ({
    url: reqAny(['UPSTASH_REDIS_REST_URL', 'KV_REST_API_URL']),
    token: reqAny(['UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_TOKEN']),
  }),
};
