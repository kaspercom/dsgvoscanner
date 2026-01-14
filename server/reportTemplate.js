const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

let pdfBrowserPromise;
function getPdfBrowser() {
  if (!pdfBrowserPromise) {
    pdfBrowserPromise = chromium.launch({ headless: true, args: ["--no-sandbox"] });
  }
  return pdfBrowserPromise;
}

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function statusBadge(status) {
  if (status === "OK") return `<span class="badge ok">OK</span>`;
  if (status === "PRÜFEN") return `<span class="badge warn">PRÜFEN</span>`;
  return `<span class="badge info">HINWEIS</span>`;
}

function severityDot(sev) {
  const cls = sev === "hoch" ? "sev-high" : sev === "mittel" ? "sev-med" : "sev-low";
  return `<span class="sev ${cls}" title="Schweregrad: ${escapeHtml(sev)}"></span>`;
}

function renderEvidence(e) {
  const t = e.type;
  if (t === "request") return `<div class="ev"><span class="evk">Request</span><code>${escapeHtml(e.value)}</code></div>`;
  if (t === "url") return `<div class="ev"><span class="evk">URL</span><code>${escapeHtml(e.value)}</code></div>`;
  if (t === "text") return `<div class="ev"><span class="evk">Hinweis</span>${escapeHtml(e.value)}</div>`;
  if (t === "domains") {
    const items = (e.value || []).map((d) => `<li><code>${escapeHtml(d)}</code></li>`).join("");
    return `<div class="ev"><span class="evk">Domains</span><ul class="evlist">${items}</ul></div>`;
  }
  if (t === "vendors") {
    const items = (e.value || []).map((d) => `<li>${escapeHtml(d)}</li>`).join("");
    return `<div class="ev"><span class="evk">Anbieter</span><ul class="evlist">${items}</ul></div>`;
  }
  if (t === "header") {
    return `<div class="ev"><span class="evk">Header</span><code>${escapeHtml(e.name)}: ${escapeHtml(e.value)}</code></div>`;
  }
  if (t === "link") {
    return `<div class="ev"><span class="evk">Link</span><code>${escapeHtml(e.text || "")}</code> <span class="muted">${escapeHtml(
      e.href || ""
    )}</span></div>`;
  }
  if (t === "form") {
    const f = e.value || {};
    return `<div class="ev"><span class="evk">Form</span><code>#${escapeHtml(f.idx)} ${escapeHtml(f.method)} ${escapeHtml(
      f.action || ""
    )}</code></div>`;
  }
  return `<div class="ev"><span class="evk">Evidenz</span><code>${escapeHtml(JSON.stringify(e))}</code></div>`;
}

function renderReportHtml({ id, createdAt, inputUrl, result }) {
  const cssPath = path.join(__dirname, "..", "public", "report.css");
  const css = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, "utf-8") : "";

  const meta = result && result.meta ? result.meta : {};
  const findings = (result && result.findings) || [];
  const screenshot = result && result.snapshot && result.snapshot.screenshotBase64 ? result.snapshot.screenshotBase64 : null;
  const summary = result && result.summary ? result.summary : { ok: 0, open: 0, total: findings.length };

  const findingsHtml = findings
    .map((f) => {
      const ev = (f.evidence || []).slice(0, 12).map(renderEvidence).join("");
      return `
        <section class="card finding" id="finding-${escapeHtml(f.id)}">
          <div class="finding-head">
            <div class="finding-title">
              ${severityDot(f.severity)}<h3>${escapeHtml(f.title)}</h3>
            </div>
            <div class="finding-badges">
              ${statusBadge(f.status)}
              <span class="sevtext">${escapeHtml(f.severity)}</span>
            </div>
          </div>
          <p class="summary">${escapeHtml(f.summary)}</p>
          <div class="grid2">
            <div>
              <div class="subhead">Empfehlung</div>
              <p class="recommendation">${escapeHtml(f.recommendation || "—")}</p>
            </div>
            <div>
              <div class="subhead">Beobachtungen (Auszug)</div>
              <div class="evidence">${ev || `<div class="muted">Keine maschinell verwertbare Evidenz hinterlegt.</div>`}</div>
            </div>
          </div>
        </section>
      `;
    })
    .join("\n");

  const thirdPartyDomains = (result && result.network && result.network.thirdPartyDomains) || [];

  return `<!doctype html>
  <html lang="de">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <title>DSGVO-Report – ${escapeHtml(meta.title || meta.finalUrl || inputUrl || "")}</title>
      <style>${css}</style>
    </head>
    <body>
      <div class="page">
        <header class="hero">
          <div class="brand">
            <div class="logo">DSGVO</div>
            <div>
              <div class="brand-title">Website DSGVO Scanner</div>
              <div class="brand-sub">Technischer Report (keine Rechtsberatung)</div>
            </div>
          </div>
          <div class="hero-right">
            <div class="kv">
              <div class="k">Scan-ID</div><div class="v"><code>${escapeHtml(id)}</code></div>
              <div class="k">Zeitpunkt</div><div class="v">${escapeHtml(new Date(createdAt).toLocaleString("de-DE"))}</div>
              <div class="k">Eingabe</div><div class="v"><code>${escapeHtml(inputUrl)}</code></div>
              <div class="k">Finale URL</div><div class="v"><code>${escapeHtml(meta.finalUrl || "—")}</code></div>
              <div class="k">HTTP</div><div class="v"><code>${escapeHtml(String(meta.httpStatus || "—"))}</code></div>
            </div>
          </div>
        </header>

        <section class="card overview">
          <div class="overview-grid">
            <div>
              <h2>Übersicht</h2>
              <p class="muted">
                Dieser Report listet ausschließlich technisch beobachtbare Signale. Aussagen wie „rechtswidrig“ werden bewusst nicht getroffen.
              </p>
              <div class="chips">
                <span class="chip"><b>${escapeHtml(String(summary.ok))}</b> OK</span>
                <span class="chip"><b>${escapeHtml(String(summary.open))}</b> offen</span>
                <span class="chip"><b>${escapeHtml(String(summary.total))}</b> Prüfpunkte</span>
              </div>
              <div class="actions">
                <a class="btn" href="/report/${escapeHtml(id)}.pdf" target="_blank" rel="noopener">PDF herunterladen</a>
                <a class="btn secondary" href="/view/${escapeHtml(id)}" target="_blank" rel="noopener">Seitenansicht (Snapshot)</a>
              </div>
            </div>
            <div class="thumb">
              ${
                screenshot
                  ? `<img alt="Seiten-Screenshot" src="data:image/png;base64,${screenshot}" />`
                  : `<div class="thumb-empty">Kein Screenshot verfügbar.</div>`
              }
            </div>
          </div>
        </section>

        <section class="card">
          <h2>Drittanbieter (Domains)</h2>
          ${
            thirdPartyDomains.length
              ? `<div class="domain-grid">${thirdPartyDomains
                  .slice(0, 60)
                  .map((d) => `<div class="domain"><code>${escapeHtml(d)}</code></div>`)
                  .join("")}</div>`
              : `<div class="muted">Keine Drittanbieter-Domains erkannt (Heuristik beim initialen Laden).</div>`
          }
        </section>

        <section class="stack">
          <h2>Prüfpunkte</h2>
          ${findingsHtml}
        </section>

        <footer class="footer">
          <div class="footbox">
            <div class="subhead">Disclaimer</div>
            <div class="muted">${escapeHtml(result && result.disclaimer ? result.disclaimer : "")}</div>
          </div>
        </footer>
      </div>
    </body>
  </html>`;
}

async function renderReportPdf({ id, createdAt, inputUrl, result }) {
  const browser = await getPdfBrowser();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const html = renderReportHtml({ id, createdAt, inputUrl, result });

  await page.setContent(html, { waitUntil: "load" });
  // Ensure images/fonts settle a bit
  await page.waitForTimeout(500);

  const pdf = await page.pdf({
    format: "A4",
    printBackground: true,
    margin: { top: "14mm", bottom: "14mm", left: "12mm", right: "12mm" },
  });

  await page.close().catch(() => {});
  return pdf;
}

module.exports = { renderReportHtml, renderReportPdf };

