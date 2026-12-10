import { config, LINK_TTL_SECONDS } from './config';
import { getMeta, listFiles, fetchParents, createResumableSession, type DriveMeta } from './google';
import { createOneTimeCode } from './store';
import { isUnder, buildPath } from './lib/allowlist.mjs';
import { versionedName } from './lib/names.mjs';
import {
  buildFindItem,
  buildHentLinkResponse,
  buildUploadResponse,
  buildTjekResponse,
} from './lib/responses.mjs';

const GOOGLE_NATIVE = /^application\/vnd\.google-apps\./;
const FOLDER_MIME = 'application/vnd.google-apps.folder';

function allowed(): Set<string> {
  return new Set(config.allowedFolderIds());
}

const metaFetcher = (id: string) => getMeta(id, 'id,name,parents');

export async function drevFind(query: string, folderId?: string) {
  const allow = allowed();
  const cache = new Map<string, string[]>();

  if (folderId && !(await isUnder(folderId, allow, fetchParents, cache))) {
    throw new Error('folderId ligger uden for de tilladte mapper');
  }
  // Afgræns enten til den angivne (tilladte) mappe, ellers til hele allowlisten.
  const roots: Set<string> = folderId ? new Set([folderId]) : allow;

  const terms = ['trashed = false'];
  if (query) {
    terms.push(`(name contains ${JSON.stringify(query)} or fullText contains ${JSON.stringify(query)})`);
  }

  const hits = await listFiles(terms.join(' and '));
  const files = [];
  for (const f of hits) {
    if (f.mimeType === FOLDER_MIME) continue;
    if (!(await isUnder(f.id, roots, fetchParents, cache))) continue;
    files.push(buildFindItem(f, await buildPath(f.id, f.name, metaFetcher)));
  }
  return { count: files.length, files };
}

export async function drevHentLink(fileId: string) {
  const allow = allowed();
  if (!(await isUnder(fileId, allow, fetchParents))) {
    throw new Error('fileId ligger uden for de tilladte mapper');
  }
  const meta = await getMeta(fileId, 'id,name,mimeType,size');
  if (!meta) throw new Error('Filen blev ikke fundet');
  if (GOOGLE_NATIVE.test(meta.mimeType)) {
    throw new Error(
      'Google-dokumenter (Docs/Sheets/Slides) kan ikke hentes som binær fil. Kun rigtige filer understøttes.',
    );
  }
  const code = await createOneTimeCode(fileId, LINK_TTL_SECONDS);
  return buildHentLinkResponse({
    url: `${config.bridgeBaseUrl()}/dl/${code}`,
    name: meta.name,
    size: meta.size,
    mimeType: meta.mimeType,
    ttl: LINK_TTL_SECONDS,
  });
}

export async function drevUploadLink(
  folderId: string,
  filnavn: string,
  mimeType: string,
  storrelse: number,
) {
  const allow = allowed();
  if (!(await isUnder(folderId, allow, fetchParents))) {
    throw new Error('folderId ligger uden for de tilladte mapper');
  }
  const existing = await listFiles(
    `${JSON.stringify(folderId)} in parents and trashed = false`,
    'files(id,name)',
  );
  const names = new Set(existing.map((f: DriveMeta) => f.name));
  const finalName = versionedName(filnavn, (c: string) => names.has(c));
  const sessionUrl = await createResumableSession(finalName, [folderId], mimeType, storrelse);
  return buildUploadResponse({ sessionUrl, finalName, requestedName: filnavn, folderId, mimeType });
}

export async function drevTjekUpload(fileId: string) {
  const allow = allowed();
  if (!(await isUnder(fileId, allow, fetchParents))) {
    throw new Error('fileId ligger uden for de tilladte mapper');
  }
  const meta = await getMeta(fileId, 'id,name,size,mimeType,parents,webViewLink,md5Checksum');
  if (!meta) throw new Error('Filen blev ikke fundet');
  return buildTjekResponse(meta, await buildPath(fileId, meta.name, metaFetcher));
}
