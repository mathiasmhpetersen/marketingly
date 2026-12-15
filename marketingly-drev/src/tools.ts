import { config, LINK_TTL_SECONDS, UPLOAD_TTL_SECONDS, UPLOAD_CHUNK_SIZE } from './config.js';
import { getMeta, listFiles, fetchParents, createResumableSession, type DriveMeta } from './google.js';
import { createOneTimeCode, createUploadSession } from './store.js';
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

interface FolderNode {
  name: string;
  parents: string[];
}

// Henter ALLE brugerens mapper i én (pagineret) forespørgsel og indekserer dem.
// Så kan afstamning og sti beregnes i hukommelsen uden kald pr. søgeresultat.
async function buildFolderIndex(): Promise<Map<string, FolderNode>> {
  const folders = await listFiles(
    `mimeType = '${FOLDER_MIME}' and trashed = false`,
    'files(id,name,parents)',
  );
  const index = new Map<string, FolderNode>();
  for (const f of folders) index.set(f.id, { name: f.name, parents: f.parents ?? [] });
  return index;
}

// Alle mappe-id'er der ER en af rødderne eller ligger under dem (BFS nedad, in-memory).
function foldersUnder(roots: Set<string>, index: Map<string, FolderNode>): Set<string> {
  const childrenOf = new Map<string, string[]>();
  for (const [id, node] of index) {
    for (const p of node.parents) {
      const arr = childrenOf.get(p);
      if (arr) arr.push(id);
      else childrenOf.set(p, [id]);
    }
  }
  const out = new Set<string>();
  const stack = [...roots];
  while (stack.length) {
    const id = stack.pop()!;
    if (out.has(id)) continue;
    out.add(id);
    for (const c of childrenOf.get(id) ?? []) stack.push(c);
  }
  return out;
}

function pathFromIndex(fileName: string, parents: string[], index: Map<string, FolderNode>): string {
  const parts = [fileName];
  const seen = new Set<string>();
  let cur: string | undefined = parents[0];
  while (cur && index.has(cur) && !seen.has(cur)) {
    seen.add(cur);
    const node: FolderNode = index.get(cur)!;
    parts.unshift(node.name);
    cur = node.parents[0];
  }
  return '/' + parts.join('/');
}

export async function drevFind(query: string, folderId?: string) {
  const index = await buildFolderIndex();
  const allowedFolders = foldersUnder(allowed(), index);

  if (folderId && !allowedFolders.has(folderId)) {
    throw new Error('folderId ligger uden for de tilladte mapper');
  }
  // Afgræns enten til den angivne mappes undertræ, ellers til hele allowlisten.
  const scope = folderId ? foldersUnder(new Set([folderId]), index) : allowedFolders;

  const terms = ['trashed = false'];
  if (query) {
    terms.push(`(name contains ${JSON.stringify(query)} or fullText contains ${JSON.stringify(query)})`);
  }

  const hits = await listFiles(terms.join(' and '));
  const files = [];
  for (const f of hits) {
    if (f.mimeType === FOLDER_MIME) continue;
    if (!(f.parents ?? []).some((p) => scope.has(p))) continue;
    files.push(buildFindItem(f, pathFromIndex(f.name, f.parents ?? [], index)));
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
  const googleSessionUrl = await createResumableSession(finalName, [folderId], mimeType, storrelse);
  // Gem Google-URL'en serverside; klienten får kun vores bro-URL.
  const sessionId = await createUploadSession(
    { googleSessionUrl, total: storrelse, finalName, folderId, mimeType },
    UPLOAD_TTL_SECONDS,
  );
  return buildUploadResponse({
    uploadUrl: `${config.bridgeBaseUrl()}/api/upload/${sessionId}`,
    chunkSize: UPLOAD_CHUNK_SIZE,
    total: storrelse,
    finalName,
    requestedName: filnavn,
    folderId,
  });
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
