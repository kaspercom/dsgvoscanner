# 🔍 DSGVO Website Scanner

Ein umfassender DSGVO-Compliance-Scanner für Websites. Analysiert Websites auf datenschutzrechtliche Konformität und erstellt detaillierte Reports.

![DSGVO Scanner](https://img.shields.io/badge/DSGVO-Scanner-blue)
![License](https://img.shields.io/badge/License-MIT-green)

## ✨ Features

- **Umfassende DSGVO-Prüfung**: SSL, Cookies, Datenschutzerklärung, Impressum, Third-Party-Services
- **Echtzeit-Analyse**: Website wird vollständig geladen und analysiert (inkl. JavaScript)
- **Detaillierte Reports**: Übersichtliche Darstellung aller Prüfungsergebnisse
- **PDF-Export**: Professionelle PDF-Reports zum Herunterladen
- **Iframe-Einbindung**: Einfache Integration in bestehende Websites
- **Modernes UI**: Responsive Design mit schöner Benutzeroberfläche

## 🔍 Geprüfte Kriterien

| Kategorie | Prüfungen |
|-----------|-----------|
| **SSL/HTTPS** | Verschlüsselung, sichere Verbindung |
| **Cookie-Banner** | Vorhandensein, Ablehnungsoption, Consent-Management |
| **Datenschutzerklärung** | Verlinkung, Vollständigkeit der Pflichtangaben |
| **Impressum** | Vorhandensein und Erreichbarkeit |
| **Third-Party-Services** | Google Analytics, Fonts, Maps, YouTube, Social Media |
| **Cookies** | First-Party, Third-Party, Tracking-Cookies |
| **Formulare** | Datenschutz-Hinweise, Newsletter Double-Opt-In |
| **Social Media** | Plugins, Share-Buttons |
| **Tracking** | Analytics, Pixel, Session Recording |

## 🚀 Installation

### Mit Docker (empfohlen)

```bash
# Repository klonen
git clone <repository-url>
cd dsgvo-scanner

# Container starten
docker-compose up -d

# Frontend: http://localhost:3000
# Backend API: http://localhost:3001
```

### Manuelle Installation

#### Backend

```bash
cd backend
npm install
npm start
```

#### Frontend

```bash
cd frontend
npm install
npm start
```

## 🔧 Konfiguration

### Umgebungsvariablen

**Backend** (`.env`):
```env
PORT=3001
NODE_ENV=production
```

**Frontend** (`.env`):
```env
REACT_APP_API_URL=http://localhost:3001
```

## 📦 Iframe-Einbindung

Der Scanner kann einfach per iframe in jede Website eingebunden werden:

```html
<iframe 
  src="https://ihr-scanner-domain.de" 
  width="100%" 
  height="800" 
  frameborder="0"
  style="border: none; border-radius: 12px; box-shadow: 0 4px 6px rgba(0,0,0,0.1);"
></iframe>
```

### Beispiel mit responsiver Höhe

```html
<div style="position: relative; width: 100%; padding-bottom: 120%;">
  <iframe 
    src="https://ihr-scanner-domain.de" 
    style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: none;"
  ></iframe>
</div>
```

## 📊 API-Endpunkte

### Website scannen

```http
POST /api/scan
Content-Type: application/json

{
  "url": "https://example.com"
}
```

**Response:**
```json
{
  "url": "https://example.com",
  "scanDate": "2024-01-15T10:30:00.000Z",
  "overallScore": 75,
  "grade": "B",
  "gradeDescription": "Gut - Nur kleinere Verbesserungen empfohlen.",
  "summary": {
    "passed": 8,
    "warnings": 3,
    "failed": 1
  },
  "categories": [...]
}
```

### PDF-Report generieren

```http
POST /api/scan/pdf
Content-Type: application/json

{
  "scanResults": { ... }
}
```

**Response:** PDF-Datei als Download

### Health Check

```http
GET /api/health
```

## 📋 Rechtliche Hinweise

Dieser Scanner bietet eine automatisierte Erstanalyse und ersetzt **keine rechtliche Beratung**. Die Ergebnisse sollten von einem Datenschutzbeauftragten oder Rechtsanwalt überprüft werden.

### Berücksichtigte Gesetze und Urteile

- **DSGVO** (Datenschutz-Grundverordnung)
- **TTDSG** (Telekommunikation-Telemedien-Datenschutz-Gesetz)
- **TMG** (Telemediengesetz)
- **EuGH "Schrems II"** - Datentransfer in Drittländer
- **LG München I** - Google Fonts Urteil
- **EuGH "Fashion ID"** - Social-Media-Plugins

## 🛠 Technologie-Stack

- **Backend**: Node.js, Express, Puppeteer, PDFKit
- **Frontend**: React, CSS3
- **Containerisierung**: Docker, Docker Compose
- **Web Server**: Nginx

## 📁 Projektstruktur

```
dsgvo-scanner/
├── backend/
│   ├── src/
│   │   ├── index.js           # Express Server
│   │   ├── routes/
│   │   │   └── scan.js        # API Routes
│   │   └── services/
│   │       ├── scanner.js     # Website-Analyse
│   │       └── pdfGenerator.js # PDF-Erstellung
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── public/
│   │   └── index.html
│   ├── src/
│   │   ├── App.js
│   │   ├── index.js
│   │   ├── index.css
│   │   └── components/
│   │       ├── Scanner.js
│   │       └── Results.js
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── docker-compose.yml
└── README.md
```

## 🔒 Sicherheit

- Alle Scans werden serverseitig durchgeführt
- Keine Speicherung von Scan-Ergebnissen
- CORS-Konfiguration für sichere iframe-Einbindung
- Keine Cookies erforderlich

## 📝 Lizenz

MIT License - Siehe [LICENSE](LICENSE) für Details.

## 🤝 Beitragen

Beiträge sind willkommen! Bitte erstellen Sie einen Pull Request oder öffnen Sie ein Issue.

## 📧 Kontakt

Bei Fragen oder Feedback erstellen Sie bitte ein Issue in diesem Repository.

---

**Hinweis:** Die Genauigkeit des Scanners hängt von der Struktur der gescannten Website ab. Dynamisch geladene Inhalte oder ungewöhnliche Implementierungen können die Ergebnisse beeinflussen.
