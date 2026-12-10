function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Mangler miljøvariabel: ${name}`);
  return v;
}

export const LINK_TTL_SECONDS = 15 * 60;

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
    url: req('UPSTASH_REDIS_REST_URL'),
    token: req('UPSTASH_REDIS_REST_TOKEN'),
  }),
};
