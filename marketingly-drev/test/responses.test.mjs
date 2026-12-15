import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHentLinkResponse,
  buildUploadResponse,
  buildTjekResponse,
  buildFindItem,
} from '../src/lib/responses.mjs';

// Sentinel-værdier der ALDRIG må dukke op i et svar til Claude.
const ACCESS = 'ya29.FAKE_ACCESS_TOKEN';
const REFRESH = '1//FAKE_REFRESH_TOKEN';

function noSecrets(obj) {
  const s = JSON.stringify(obj);
  assert.equal(s.includes(ACCESS), false, 'access-token lækkede');
  assert.equal(s.includes(REFRESH), false, 'refresh-token lækkede');
}

test('hent-link-svar lækker ingen token', () => {
  noSecrets(
    buildHentLinkResponse({ url: 'https://bro/dl/abc', name: 'x.mp4', size: '123', mimeType: 'video/mp4', ttl: 900 }),
  );
});

test('upload-svar lækker ingen token', () => {
  noSecrets(
    buildUploadResponse({
      uploadUrl: 'https://marketingly-drev.vercel.app/api/upload/abc123',
      chunkSize: 4194304,
      total: 12345,
      finalName: 'x.mp4',
      requestedName: 'x.mp4',
      folderId: 'f',
    }),
  );
});

test('upload-svar peger på bro-domænet, ikke googleapis', () => {
  const r = buildUploadResponse({
    uploadUrl: 'https://marketingly-drev.vercel.app/api/upload/abc123',
    chunkSize: 4194304,
    total: 12345,
    finalName: 'x.mp4',
    requestedName: 'x.mp4',
    folderId: 'f',
  });
  assert.equal(r.uploadUrl.includes('googleapis.com'), false);
  assert.equal(r.uploadUrl.startsWith('https://marketingly-drev.vercel.app/api/upload/'), true);
  assert.equal(r.chunkSize, 4194304);
});

test('tjek-svar lækker ingen token', () => {
  noSecrets(
    buildTjekResponse(
      { id: '1', name: 'x', size: '1', mimeType: 'video/mp4', webViewLink: 'https://drive.google.com/x' },
      '/sti/x',
    ),
  );
});

test('find-item lækker ingen token', () => {
  noSecrets(buildFindItem({ id: '1', name: 'x', size: '1', mimeType: 'video/mp4', modifiedTime: 't' }, '/sti/x'));
});

test('upload-svar markerer omdøbning korrekt', () => {
  const r = buildUploadResponse({
    uploadUrl: 'https://marketingly-drev.vercel.app/api/upload/x',
    chunkSize: 4194304,
    total: 10,
    finalName: 'a_v2.mp4',
    requestedName: 'a.mp4',
    folderId: 'f',
  });
  assert.equal(r.renamed, true);
  assert.equal(r.finalName, 'a_v2.mp4');
});
