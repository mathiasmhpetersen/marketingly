#!/usr/bin/env node
// Henter et offline refresh-token via loopback-OAuth (Desktop-app OAuth-klient).
// Kør:  GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... npm run refresh-token
// Valgfrit:  GOOGLE_SCOPES="..." for at ændre scopes.

import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { exec } from 'node:child_process';

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const SCOPES =
  process.env.GOOGLE_SCOPES ||
  'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/drive.file';

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error('Sæt GOOGLE_CLIENT_ID og GOOGLE_CLIENT_SECRET som miljøvariabler først.');
  process.exit(1);
}

const state = randomBytes(8).toString('hex');
let port;
let redirectUri;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  if (!url.pathname.startsWith('/oauth')) {
    res.writeHead(404);
    res.end();
    return;
  }
  const code = url.searchParams.get('code');
  if (!code || url.searchParams.get('state') !== state) {
    res.writeHead(400);
    res.end('Ugyldigt svar');
    return;
  }
  try {
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const j = await r.json();
    if (!j.refresh_token) {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(
        'Intet refresh_token modtaget. Fjern appens adgang på https://myaccount.google.com/permissions og kør igen.',
      );
      console.error('\nFEJL: intet refresh_token i svaret:', j);
    } else {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Færdig! Luk fanen – dit refresh-token står i terminalen.');
      console.log('\n==== GOOGLE_REFRESH_TOKEN ====\n' + j.refresh_token + '\n==============================');
      console.log('Scopes brugt:', SCOPES, '\n');
    }
  } catch (e) {
    res.writeHead(500);
    res.end('Fejl');
    console.error(e);
  } finally {
    setTimeout(() => server.close(() => process.exit(0)), 500);
  }
});

server.listen(0, '127.0.0.1', () => {
  port = server.address().port;
  redirectUri = `http://127.0.0.1:${port}/oauth`;
  const authUrl =
    'https://accounts.google.com/o/oauth2/v2/auth?' +
    new URLSearchParams({
      client_id: CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: SCOPES,
      access_type: 'offline',
      prompt: 'consent',
      state,
    });
  console.log('\nÅbn denne URL og log ind som mathias.mh.petersen21@gmail.com:\n\n' + authUrl + '\n');
  const opener =
    process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
  exec(`${opener} "${authUrl}"`);
});
