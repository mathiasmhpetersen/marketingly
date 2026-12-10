import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { checkBearer } from '../src/lib/auth.mjs';
import { config } from '../src/config.js';
import { drevFind, drevHentLink, drevUploadLink, drevTjekUpload } from '../src/tools.js';

function textResult(data: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] };
}

function errResult(e: unknown) {
  return {
    content: [{ type: 'text' as const, text: `Fejl: ${e instanceof Error ? e.message : String(e)}` }],
    isError: true,
  };
}

function buildServer(): McpServer {
  const server = new McpServer({ name: 'marketingly-drev', version: '1.0.0' });

  server.tool(
    'drev_find',
    'Søg efter filer i de tilladte Drev-mapper (og undermapper). Returnerer id, navn, størrelse, mimeType, sti og ændret-tidspunkt.',
    {
      query: z.string().describe('Søgetekst (filnavn eller indhold)'),
      folderId: z.string().optional().describe('Afgræns til en bestemt tilladt mappe (valgfri)'),
    },
    async ({ query, folderId }) => {
      try {
        return textResult(await drevFind(query, folderId));
      } catch (e) {
        return errResult(e);
      }
    },
  );

  server.tool(
    'drev_hent_link',
    'Returnér et engangs-downloadlink (gyldigt 15 min, understøtter Range/resume) der streamer filen fra Drev. Linket indeholder ingen token.',
    { fileId: z.string().describe('Drev fil-id') },
    async ({ fileId }) => {
      try {
        return textResult(await drevHentLink(fileId));
      } catch (e) {
        return errResult(e);
      }
    },
  );

  server.tool(
    'drev_upload_link',
    "Opret en Google resumable upload-session i en tilladt mappe og returnér session-URL'en. Overskriver aldrig; ved navnekonflikt tilføjes _v2, _v3 ...",
    {
      folderId: z.string().describe('Id på den tilladte mappe filen skal ligge i'),
      filnavn: z.string().describe('Ønsket filnavn'),
      mimeType: z.string().describe('Filens MIME-type, fx video/mp4'),
      storrelse: z.number().int().nonnegative().describe('Filstørrelse i bytes'),
    },
    async ({ folderId, filnavn, mimeType, storrelse }) => {
      try {
        return textResult(await drevUploadLink(folderId, filnavn, mimeType, storrelse));
      } catch (e) {
        return errResult(e);
      }
    },
  );

  server.tool(
    'drev_tjek_upload',
    'Bekræft at en uploadet fil ligger i en tilladt mappe; returnér webViewLink og størrelse.',
    { fileId: z.string().describe('Drev fil-id (fra den afsluttede upload)') },
    async ({ fileId }) => {
      try {
        return textResult(await drevTjekUpload(fileId));
      } catch (e) {
        return errResult(e);
      }
    },
  );

  return server;
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end('Method Not Allowed');
    return;
  }
  if (!checkBearer(req.headers['authorization'], config.connectorToken())) {
    res.statusCode = 401;
    res.setHeader('WWW-Authenticate', 'Bearer');
    res.end('Unauthorized');
    return;
  }

  let body = req.body;
  if (typeof body === 'string' && body.length) {
    try {
      body = JSON.parse(body);
    } catch {
      /* lad transporten håndtere det */
    }
  }

  const server = buildServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => {
    transport.close();
    server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, body);
}
