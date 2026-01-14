# DSGVO Scanner App

Ein Next.js-basiertes Tool zur automatisierten Überprüfung von Websites auf DSGVO-Konformität (GDPR Compliance).
Das Tool scannt Websites nach technischen Merkmalen und erstellt einen detaillierten PDF-Bericht.

## Funktionen

- **SSL-Check**: Überprüft, ob die Verbindung sicher ist.
- **Cookie-Scan**: Listet Cookies auf, die beim initialen Laden gesetzt werden.
- **Externe Tracker**: Erkennt Google Analytics, Facebook Pixel und andere Tracker.
- **Google Fonts**: Prüft, ob Schriftarten von Google-Servern geladen werden (Datenschutzproblem).
- **Rechtstexte**: Sucht nach Impressum und Datenschutzerklärung.
- **PDF-Report**: Generiert einen professionellen "Audit-Report" zum Download.
- **Embed-fähig**: Kann per Iframe in andere Websites eingebunden werden.

## Installation & Start

1. Repository klonen:
   ```bash
   git clone <repo-url>
   cd <repo-dir>
   ```

2. Abhängigkeiten installieren:
   ```bash
   npm install
   ```

3. Entwicklungsserver starten:
   ```bash
   npm run dev
   ```
   Die App ist unter `http://localhost:3000` erreichbar.

## Deployment

Das Projekt kann auf jedem Node.js-fähigen Server (VPS, Docker) oder Plattformen wie Vercel deployed werden.
**Hinweis für Serverless (Vercel/Netlify):** Für Serverless-Umgebungen muss ggf. `puppeteer-core` und `@sparticuz/chromium` verwendet werden, da das Standard-Puppeteer zu groß für Serverless-Functions sein kann.

## Einbindung (Iframe)

Um den Scanner auf einer anderen Website einzubinden:

```html
<iframe src="https://ihre-scanner-domain.de" width="100%" height="800" frameborder="0"></iframe>
```

## Rechtlicher Hinweis

Dieser Scanner führt eine technische Analyse durch. Die Ergebnisse stellen keine Rechtsberatung dar. Ein grünes Ergebnis garantiert keine 100%ige Rechtssicherheit.
