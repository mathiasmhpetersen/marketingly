#!/usr/bin/env node
// EMPIRISK TEST: Kan scope "drive.file" ALENE uploade en NY fil ind i en
// eksisterende mappe, som appen ikke selv har oprettet?
//
// Kør som allerførste skridt:
//   GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... npm run test:drivefile
//
// Testfolder er som standard "Claude - klar til Grok". Ændr med TEST_FOLDER_ID=...
// Scriptet logger ind med KUN drive.file, uploader en lillebitte testfil, tjekker
// at den faktisk landede i mappen, og sletter den igen.

import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { exec } from 'node:child_process';

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const TEST_FOLDER_ID = process.env.TEST_FOLDER_ID || '19g50ikhF3DmJOkB6Q8Z86TBkcpHhxnOj'; // "Claude - klar til Grok"
const SCOPE = 'https://www.googleapis.com/auth/drive.file';

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error('Sæt GOOGLE_CLIENT_ID og GOOGLE_CLIENT_SECRET først.');
  process.exit(1);
}

function fail(msg) {
  console.log('\n❌ DRIVE.FILE-TEST: FEJLEDE');
  console.log(msg);
  console.log(
    '\nAnbefaling: drive.file kan ikke skrive i denne eksisterende mappe. Skift GOOGLE_SCOPES\n' +
      'til fuld "https://www.googleapis.com/auth/drive" (se README → "Hvis testen fejler").\n' +
      'Sikkerheden bæres så af allowlisten i koden + at broen hverken kan slette, dele eller omdøbe.',
  );
}

function pass(id) {
  console.log('\n✅ DRIVE.FILE-TEST: BESTÅET');
  console.log(
    `drive.file kunne uploade en ny fil (id ${id}) ind i den eksisterende mappe.\n` +
      'Behold GOOGLE_SCOPES = drive.readonly + drive.file (mindst privilegium).',
  );
}

const state = randomBytes(8).toString('hex');
let port;
let redirectUri;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${port}`);
  const code = url.searchParams.get('code');
  if (!code || url.searchParams.get('state') !== state) {
    res.writeHead(400);
    res.end('bad');
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Testen kører i terminalen. Du kan lukke fanen.');

  try {
    const tok = await (
      await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: CLIENT_ID,
          client_secret: CLIENT_SECRET,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      })
    ).json();
    const at = tok.access_token;
    if (!at) {
      fail('Kunne ikke få access_token: ' + JSON.stringify(tok));
      return;
    }

    // Opret en ny fil med parent = den eksisterende testmappe (multipart upload).
    const metadata = JSON.stringify({
      name: `drivefile-test-${Date.now()}.txt`,
      parents: [TEST_FOLDER_ID],
    });
    const boundary = 'b' + randomBytes(8).toString('hex');
    const content = 'drive.file scope test';
    const multipart =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
      `--${boundary}\r\nContent-Type: text/plain\r\n\r\n${content}\r\n--${boundary}--`;

    const up = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,parents&supportsAllDrives=true',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${at}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: multipart,
      },
    );
    const upj = await up.json();

    if (!up.ok) {
      fail(`Google afviste oprettelsen (HTTP ${up.status}): ${JSON.stringify(upj)}`);
    } else if (!Array.isArray(upj.parents) || !upj.parents.includes(TEST_FOLDER_ID)) {
      fail(
        `Filen blev oprettet (id ${upj.id}) men IKKE i mappen (parents=${JSON.stringify(upj.parents)}). ` +
          'drive.file ignorerede parent-mappen.',
      );
    } else {
      pass(upj.id);
    }

    // Ryd op (drive.file må slette filer den selv har oprettet).
    if (upj.id) {
      await fetch(`https://www.googleapis.com/drive/v3/files/${upj.id}?supportsAllDrives=true`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${at}` },
      });
      console.log('(testfilen er ryddet op igen)');
    }
  } catch (e) {
    fail(String(e));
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
      scope: SCOPE,
      access_type: 'offline',
      prompt: 'consent',
      state,
    });
  console.log(
    '\n[drive.file-test] Åbn og godkend som mathias.mh.petersen21@gmail.com:\n\n' + authUrl + '\n',
  );
  const opener =
    process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
  exec(`${opener} "${authUrl}"`);
});
