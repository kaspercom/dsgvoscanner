# Website DSGVO Scanner (MVP)

Ein kleines, per `iframe` einbindbares Tool, das eine Website **technisch** analysiert und einen Report inkl. **PDF-Export** erzeugt.

Wichtig: Das Tool trifft **keine juristischen Aussagen** („rechtswidrig“ o. ä.). Es listet ausschließlich **automatisch beobachtbare** Signale (Heuristiken) und formuliert daraus „prüfen“-Hinweise. Für eine rechtssichere Bewertung braucht es immer Kontext (Zwecke, Verträge, Einwilligungen, etc.).

## Starten (lokal)

Voraussetzungen:

- Node.js (empfohlen: 20+)

Install:

```bash
npm install
```

Playwright Browser installieren (einmalig):

```bash
npx playwright install chromium
```

Start:

```bash
npm run dev
```

Dann öffnen:

- Startseite: `http://localhost:3000/`
- Embed-Widget: `http://localhost:3000/embed`

## Endpunkte

- `POST /api/scan` `{ "url": "https://example.com" }` → `{ "id": "..." }`
- `GET /report/:id` HTML Report
- `GET /report/:id.pdf` PDF Export
- `GET /view/:id` Snapshot-Ansicht (Overlay/Markierungen)

## iframe Einbindung

```html
<iframe src="https://DEINE-DOMAIN/embed" style="width:100%;height:760px;border:0"></iframe>
```
