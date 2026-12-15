# Drev-bro (marketingly-drev)

En lille MCP-server der lader Claude i skyen **hente og uploade store filer** i dit Google Drev uden connector-grænsen (10 MB download / 6,5 MB upload). Tilføjes som custom connector i claude.ai med `static_headers` (Bearer-token), præcis som Tajmer MCP.

- **Download:** `drev_hent_link` giver et engangslink på bro-domænet, der streamer filen fra Drev (Range/resume, flere hundrede MB).
- **Upload:** `drev_upload_link` giver en Google resumable upload-session-URL, som Claude PUT'er bytes direkte op til med `curl` (uden om connectoren → ingen størrelsesgrænse).
- **Sikkerhed:** Kun to tilladte mapper + undermapper. Ingen sletning, deling, rettighedsændring, omdøbning eller flytning. Tokens returneres aldrig til Claude.

---

## Værktøjer

| Værktøj | Hvad det gør |
|---|---|
| `drev_find(query, folderId?)` | Søger filer i de tilladte mapper (+ undermapper). Returnerer id, navn, størrelse, mimeType, sti, ændret-tidspunkt. |
| `drev_hent_link(fileId)` | Engangs-downloadlink `https://<bro>/dl/<kode>`, 15 min, Range/resume. |
| `drev_upload_link(folderId, filnavn, mimeType, størrelse)` | Opretter resumable upload-session i en tilladt mappe, returnerer session-URL. `_v2/_v3` ved navnekonflikt – overskriver aldrig. |
| `drev_tjek_upload(fileId)` | Bekræfter at filen ligger i en tilladt mappe; returnerer link + størrelse. |

---

## Allowlist (sat i `ALLOWED_FOLDER_IDS`)

| Mappe | Id |
|---|---|
| Aktive kunder | `1-UaEsOZm9yhZzThbkAai36AUA-kjdtgA` |
| Manuskripter og videoer | `1wc2ijWQPDt0kUBsmbwUZH9CB3WnqlysP` |

Alt uden for disse to mapper (og deres undermapper) afvises.

---

## Morgen-guide – trin for trin

Du skal bruge: en Google Cloud-konto og en Vercel-konto (Pro).

### 0) Google Cloud: projekt + OAuth-klient (ca. 5 min)
1. Gå til <https://console.cloud.google.com/> → opret et projekt (fx "marketingly-drev").
2. **APIs & Services → Library → Google Drive API → Enable.**
3. **APIs & Services → OAuth consent screen:**
   - User type: **External**. Udfyld app-navn + din mail.
   - Tilføj scopes: `.../auth/drive.readonly` og `.../auth/drive.file`.
   - Tilføj dig selv som **Test user**.
   - **Vigtigt:** Tryk **Publish app → In production.** (I "Testing" udløber refresh-tokenet efter 7 dage.) Du får en "unverified app"-advarsel, som du selv klikker forbi – det er fint for privat brug.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID → Application type: Desktop app.** Notér **Client ID** og **Client secret**.

### 1) FØRST: test at `drive.file` kan uploade ind i en eksisterende mappe
Dette afgør scope. Kør i projektmappen:

```bash
npm install
GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... npm run test:drivefile
```

Log ind som `mathias.mh.petersen21@gmail.com`. Scriptet uploader en bitte testfil ind i **"Claude - klar til Grok"** (en mappe uden for allowlisten, så den ikke roder i produktionsmapperne), tjekker at den landede rigtigt, og sletter den igen.

- **✅ BESTÅET:** behold scope = `drive.readonly` + `drive.file` (standard). Gå til trin 2.
- **❌ FEJLEDE:** se **"Hvis testen fejler"** nederst, og vælg scope derefter, før trin 2.

### 2) Generér refresh-token
```bash
# Standard-scope (hvis testen bestod):
GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... npm run refresh-token

# ELLER, hvis testen fejlede og du vælger fuld drive:
GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... \
  GOOGLE_SCOPES="https://www.googleapis.com/auth/drive" npm run refresh-token
```
Kopiér `GOOGLE_REFRESH_TOKEN` fra terminalen.

### 3) Upstash Redis (engangskoder)
I Vercel-dashboardet: **Storage → Create → Upstash (Redis/KV).** Notér `UPSTASH_REDIS_REST_URL` og `UPSTASH_REDIS_REST_TOKEN` (findes under integrationens "REST API"/".env"-fane).

### 4) Deploy til Vercel (Pro)
Peg et **nyt** Vercel-projekt på denne mappe (`marketingly-drev`). Hvis projektet ligger i et undermappe-repo: sæt **Root Directory = `marketingly-drev`** i Vercel. Sæt disse **Environment Variables**:

| Navn | Værdi |
|---|---|
| `CLAUDE_CONNECTOR_TOKEN` | en lang tilfældig streng (fx `openssl rand -hex 32`) |
| `GOOGLE_CLIENT_ID` | fra trin 0 |
| `GOOGLE_CLIENT_SECRET` | fra trin 0 |
| `GOOGLE_REFRESH_TOKEN` | fra trin 2 |
| `ALLOWED_FOLDER_IDS` | `1-UaEsOZm9yhZzThbkAai36AUA-kjdtgA,1wc2ijWQPDt0kUBsmbwUZH9CB3WnqlysP` |
| `BRIDGE_BASE_URL` | dit bro-domæne, fx `https://marketingly-drev.vercel.app` (uden `/` til sidst) |
| `UPSTASH_REDIS_REST_URL` | fra trin 3 |
| `UPSTASH_REDIS_REST_TOKEN` | fra trin 3 |

Deploy. MCP-endpointet er så `https://<bro>/mcp`.

### 5) claude.ai → Allowed websites
I claude.ai-indstillingerne under **Allowed websites** (så Claude må hente/`curl`e disse):
- `<bro-domæne>` (fx `marketingly-drev.vercel.app`) – til `/dl/`-downloadlinks.
- `www.googleapis.com` – til upload (`curl PUT` til Google-upload-sessionen).

### 6) Tilføj som custom connector i claude.ai
**Settings → Connectors → Add custom connector:**
- **URL:** `https://<bro>/mcp`
- **Advanced / static headers:**
  ```json
  { "Authorization": "Bearer <CLAUDE_CONNECTOR_TOKEN>" }
  ```
  (samme token som i Vercel env).

Herefter kan Claude kalde `drev_find`, `drev_hent_link`, `drev_upload_link`, `drev_tjek_upload`.

---

## Hvis `drive.file`-testen fejler

Googles scope-definition siger at `drive.file` kun dækker filer appen selv har oprettet eller fået via Picker. En eksisterende mappe appen aldrig har "åbnet" falder sandsynligvis uden for – så uploads ind i Aktive kunder / Manuskripter kan fejle. Der findes **ingen** smallere skrive-scope end fuld `drive` der kan skrive i vilkårlige eksisterende mapper (Picker kræver en interaktiv UI, hvilket ikke passer til en MCP-backend).

**Anbefaling hvis testen fejler:** Brug `GOOGLE_SCOPES="https://www.googleapis.com/auth/drive"` (fuld). Sikkerheden hviler så på:
- **Kode-allowlisten** håndhæves på *hver* operation (fil/mappe skal ligge under en tilladt rod – ellers afvist).
- Broen eksponerer **ingen** værktøjer til at slette, dele, ændre rettigheder, omdøbe eller flytte. Kun læs/hent + opret nye filer.
- Det brede scope ligger kun i refresh-tokenet i Vercel env – det når aldrig ud til Claude.

Koden kræver ingen ændring ved scope-skift – kun `GOOGLE_SCOPES` når du genererer refresh-tokenet (+ scope på OAuth consent screen).

---

## Upload af store filer (via broen — ALDRIG googleapis.com direkte)

Claudes sky-miljø blokerer `www.googleapis.com`, så uploads går gennem broens eget
domæne i bidder under Vercels 4,5 MB request-grænse. Serveren videresender hver bid
til Googles resumable session (gemt serverside; URL'en forlader aldrig serveren).

**Sådan kalder Claude det:**

1. Bed om en upload-URL (brug filens FAKTISKE størrelse i bytes):
   `drev_upload_link(folderId, filnavn, mimeType, størrelse)`
   → svarer `{ uploadUrl, chunkSize, total, finalName, renamed }`.

2. Send filen i bidder til `uploadUrl` med PUT + `Content-Range`:

```bash
FILE="video.mp4"
URL="<uploadUrl fra drev_upload_link>"
TOTAL=$(stat -f%z "$FILE" 2>/dev/null || stat -c%s "$FILE")
CHUNK=4194304                      # 4 MiB (fra chunkSize). Skal være multiplum af 256 KB.
i=0
while [ $((i*CHUNK)) -lt "$TOTAL" ]; do
  START=$((i*CHUNK))
  dd if="$FILE" bs="$CHUNK" skip=$i count=1 of=/tmp/_chunk 2>/dev/null
  LEN=$(stat -f%z /tmp/_chunk 2>/dev/null || stat -c%s /tmp/_chunk)
  END=$((START+LEN-1))
  curl -s -X PUT "$URL" \
    -H "Content-Type: application/octet-stream" \
    -H "Content-Range: bytes $START-$END/$TOTAL" \
    --data-binary @/tmp/_chunk
  i=$((i+1))
done
rm -f /tmp/_chunk
```

- Undervejs svarer serveren **308** (fortsæt). Sidste bid giver **200** med JSON:
  `{"ok":true,"fileId":"...","name":"...","size":...}`.
- **Genoptag efter afbrud:** spørg hvor langt Google er nået, og fortsæt derfra:
  ```bash
  curl -s -D - -X PUT "$URL" -H "Content-Range: bytes */$TOTAL"
  # -> 308 med "Range: bytes=0-<sidste modtaget>". Genoptag fra <sidste>+1.
  ```
- Bekræft til sidst med `drev_tjek_upload(fileId)` (størrelse + webViewLink).

Overskriver aldrig: findes filnavnet, bliver det `_v2`, `_v3` … (se `renamed`/`finalName`).
Upload-sessionen udløber efter 60 min.

---

## Udvikling / test
```bash
npm test        # 46 enhedstests (allowlist, versionering, range, content-range, auth, token-læk) – ingen netværk nødvendig
npm run typecheck
```

## Arkitektur
- `api/mcp.ts` – MCP over HTTP (Streamable HTTP, stateless), Bearer-auth.
- `api/dl/[code].ts` – streaming-download med Range/resume; brænder engangskoden efter fuld levering.
- `src/google.ts` – OAuth refresh→access-token (cachet), Drive-kald.
- `src/store.ts` – engangskoder i Upstash Redis (TTL 15 min).
- `src/tools.ts` – de fire værktøjer.
- `src/lib/*.mjs` – ren, testet logik (allowlist, filnavn-versionering, range, auth, svar-byggere).
