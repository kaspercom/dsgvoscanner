const { JSDOM } = require("jsdom");

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function safeUrl(u) {
  try {
    return new URL(u);
  } catch {
    return null;
  }
}

function absolutizeDom(html, baseUrl) {
  const dom = new JSDOM(html);
  const doc = dom.window.document;

  const base = doc.querySelector("base");
  if (!base) {
    const b = doc.createElement("base");
    b.setAttribute("href", baseUrl.toString());
    const head = doc.querySelector("head");
    if (head) head.prepend(b);
  }

  const attrs = [
    ["a", "href"],
    ["link", "href"],
    ["script", "src"],
    ["img", "src"],
    ["source", "src"],
    ["video", "src"],
    ["audio", "src"],
    ["iframe", "src"],
    ["form", "action"],
  ];

  for (const [sel, attr] of attrs) {
    for (const el of Array.from(doc.querySelectorAll(`${sel}[${attr}]`))) {
      const v = el.getAttribute(attr);
      if (!v) continue;
      if (/^(mailto:|tel:|javascript:|data:|#)/i.test(v)) continue;
      try {
        const abs = new URL(v, baseUrl).toString();
        el.setAttribute(attr, abs);
      } catch {
        // ignore
      }
    }
  }

  return dom.serialize();
}

function buildAnnotations(result) {
  const annotations = [];
  const findings = (result && result.findings) || [];

  // Very conservative: we only annotate generic containers we can find by common patterns,
  // plus obvious legal links (datenschutz/impressum) to make "Punkte direkt auf der Seite" tangible.
  annotations.push({
    id: "legal_links",
    title: "Rechts-Links (Heuristik)",
    selectorCandidates: [
      "a[href*='datenschutz' i]",
      "a[href*='privacy' i]",
      "a[href*='impressum' i]",
      "a[href*='imprint' i]",
    ],
  });

  annotations.push({
    id: "cookie_banner",
    title: "Cookie-/Consent-Container (Heuristik)",
    selectorCandidates: [
      "[id*='cookie' i]",
      "[class*='cookie' i]",
      "[id*='consent' i]",
      "[class*='consent' i]",
      "[class*='cmp' i]",
      "[id*='cmp' i]",
      "[class*='tcf' i]",
    ],
  });

  annotations.push({
    id: "forms",
    title: "Formulare",
    selectorCandidates: ["form"],
  });

  // Add a compact list of open findings for sidebar
  const open = findings.filter((f) => f.status !== "OK");
  return { annotations, open };
}

function renderSnapshotHtml({ id, createdAt, inputUrl, result }) {
  const meta = result && result.meta ? result.meta : {};
  const baseUrl = safeUrl(meta.finalUrl || inputUrl);
  const rawHtml = result && result.snapshot && result.snapshot.html ? result.snapshot.html : "<html><body>Kein Snapshot vorhanden.</body></html>";

  const finalHtml = baseUrl ? absolutizeDom(rawHtml, baseUrl) : rawHtml;
  const { annotations, open } = buildAnnotations(result);

  // Inject overlay script & sidebar UI
  const payload = {
    scanId: id,
    createdAt,
    inputUrl,
    finalUrl: meta.finalUrl || inputUrl,
    annotations,
    openFindings: open.map((f) => ({ id: f.id, title: f.title, status: f.status, severity: f.severity })),
  };

  // Insert right before </body> if possible
  const injection = `
<!-- DSGVO-Scanner Snapshot Overlay -->
<script>
  window.__DSGVO_SCAN__ = ${JSON.stringify(payload)};
</script>
<script src="/snapshot.js"></script>
`;

  if (finalHtml.includes("</body>")) {
    return finalHtml.replace("</body>", `${injection}</body>`);
  }
  return `${finalHtml}${injection}`;
}

module.exports = { renderSnapshotHtml };

