const { chromium } = require("playwright");
const { JSDOM } = require("jsdom");
const { getDomain } = require("tldts");

let browserPromise;

function getBrowser() {
  if (!browserPromise) {
    browserPromise = chromium.launch({
      headless: true,
      args: ["--no-sandbox"],
    });
  }
  return browserPromise;
}

function safeUrl(u) {
  try {
    return new URL(u);
  } catch {
    return null;
  }
}

function normalizeHost(hostname) {
  return hostname.replace(/^www\./i, "").toLowerCase();
}

function registrableDomain(url) {
  const d = getDomain(url.hostname);
  return d ? d.toLowerCase() : normalizeHost(url.hostname);
}

function uniq(arr) {
  return Array.from(new Set(arr));
}

function classifyRequest(urlStr) {
  const u = safeUrl(urlStr);
  if (!u) return null;
  const host = normalizeHost(u.hostname);

  const known = [
    { key: "google-analytics", match: /google-analytics\.com|googletagmanager\.com|gtag\/js|collect\?/i, label: "Google Analytics / Tag Manager" },
    { key: "google-fonts", match: /fonts\.googleapis\.com|fonts\.gstatic\.com/i, label: "Google Fonts" },
    { key: "facebook", match: /connect\.facebook\.net|facebook\.com\/tr|fbevents\.js/i, label: "Meta/Facebook Pixel" },
    { key: "youtube", match: /youtube\.com|ytimg\.com/i, label: "YouTube" },
    { key: "doubleclick", match: /doubleclick\.net/i, label: "DoubleClick" },
    { key: "hotjar", match: /hotjar\.com|hj\.js/i, label: "Hotjar" },
    { key: "cloudflare", match: /cloudflare\.com|cloudflareinsights\.com/i, label: "Cloudflare" },
  ];

  for (const k of known) {
    if (k.match.test(urlStr) || k.match.test(host)) return k;
  }
  return { key: "unknown-third-party", label: "Drittanbieter" };
}

function summarizeHeaders(headers) {
  const h = Object.fromEntries(Object.entries(headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
  const pick = (name) => (h[name] ? String(h[name]) : null);
  return {
    strictTransportSecurity: pick("strict-transport-security"),
    contentSecurityPolicy: pick("content-security-policy"),
    referrerPolicy: pick("referrer-policy"),
    permissionsPolicy: pick("permissions-policy"),
    setCookie: h["set-cookie"] ? String(h["set-cookie"]) : null,
    server: pick("server"),
  };
}

function makeFinding({ id, title, status, severity, summary, evidence, recommendation }) {
  return {
    id,
    title,
    status, // "OK" | "PRÜFEN" | "HINWEIS"
    severity, // "niedrig" | "mittel" | "hoch"
    summary,
    evidence: evidence || [],
    recommendation,
  };
}

function textIncludesAny(t, words) {
  const s = String(t || "").toLowerCase();
  return words.some((w) => s.includes(w));
}

function scoreSummary(findings) {
  const total = findings.length;
  const open = findings.filter((f) => f.status !== "OK").length;
  return { total, open, ok: total - open };
}

async function scanWebsite(inputUrl) {
  const url = safeUrl(inputUrl);
  if (!url) throw new Error("Ungültige URL");

  const browser = await getBrowser();
  const context = await browser.newContext({
    javaScriptEnabled: true,
    ignoreHTTPSErrors: true,
    viewport: { width: 1280, height: 720 },
    userAgent:
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36 DSGVO-Scanner/0.1",
  });

  const page = await context.newPage();

  const requests = [];
  const responses = [];
  page.on("requestfinished", (req) => {
    requests.push({
      url: req.url(),
      resourceType: req.resourceType(),
    });
  });
  page.on("response", (res) => {
    responses.push({
      url: res.url(),
      status: res.status(),
      headers: res.headers(),
    });
  });

  const start = Date.now();
  let mainResponse;
  try {
    mainResponse = await page.goto(url.toString(), {
      waitUntil: "domcontentloaded",
      timeout: 45_000,
    });
    // Give the page a moment to load common scripts/banners.
    await page.waitForTimeout(1500);
    // Try to settle network a bit; if it times out, continue anyway.
    await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
  } catch (e) {
    await page.close().catch(() => {});
    await context.close().catch(() => {});
    throw new Error(`Navigation fehlgeschlagen: ${e && e.message ? e.message : "Unbekannter Fehler"}`);
  }

  const end = Date.now();
  const finalUrl = safeUrl(page.url()) || url;
  const title = await page.title().catch(() => "");
  const html = await page.content().catch(() => "");

  const screenshotBase64 = await page
    .screenshot({ fullPage: true, type: "png" })
    .then((b) => b.toString("base64"))
    .catch(() => null);

  const mainHeaders = summarizeHeaders(mainResponse ? mainResponse.headers() : {});
  const mainStatus = mainResponse ? mainResponse.status() : null;

  // DOM analysis (server-side, stable)
  const dom = new JSDOM(html);
  const doc = dom.window.document;

  const anchors = Array.from(doc.querySelectorAll("a[href]")).map((a) => ({
    text: (a.textContent || "").trim().slice(0, 160),
    href: a.getAttribute("href") || "",
  }));

  const forms = Array.from(doc.querySelectorAll("form")).map((f, idx) => {
    const action = f.getAttribute("action") || "";
    const method = (f.getAttribute("method") || "GET").toUpperCase();
    const inputs = Array.from(f.querySelectorAll("input, textarea, select")).map((el) => ({
      tag: el.tagName.toLowerCase(),
      type: (el.getAttribute("type") || "").toLowerCase(),
      name: el.getAttribute("name") || "",
      id: el.getAttribute("id") || "",
      placeholder: el.getAttribute("placeholder") || "",
    }));
    return { idx, action, method, inputs };
  });

  const pageText = (doc.body ? doc.body.textContent : "") || "";

  const hasPrivacyLink = anchors.some((a) => textIncludesAny(a.text, ["datenschutz", "privacy"]) || /datenschutz|privacy/i.test(a.href));
  const hasImprintLink = anchors.some((a) => textIncludesAny(a.text, ["impressum", "imprint"]) || /impressum|imprint/i.test(a.href));

  // Cookie/consent banner heuristic
  const cookieKeywordHit =
    textIncludesAny(pageText, ["cookie", "cookies", "einwilligung", "zustimmen", "ablehnen", "consent", "präferenzen", "privacy settings"]) ||
    !!doc.querySelector(
      [
        "[id*='cookie' i]",
        "[class*='cookie' i]",
        "[id*='consent' i]",
        "[class*='consent' i]",
        "[class*='cmp' i]",
        "[id*='cmp' i]",
        "[class*='tcf' i]",
      ].join(",")
    );

  // Third-party requests
  const baseDomain = registrableDomain(finalUrl);
  const reqUrls = uniq(requests.map((r) => r.url));
  const thirdParty = [];
  for (const ru of reqUrls) {
    const u = safeUrl(ru);
    if (!u) continue;
    const rd = registrableDomain(u);
    if (rd && rd !== baseDomain) {
      thirdParty.push({
        url: ru,
        domain: rd,
        classification: classifyRequest(ru),
      });
    }
  }

  const thirdPartyDomains = uniq(thirdParty.map((t) => t.domain)).sort();
  const thirdPartyByKey = thirdParty.reduce((acc, t) => {
    const k = t.classification ? t.classification.key : "unknown-third-party";
    acc[k] = acc[k] || { label: t.classification ? t.classification.label : "Drittanbieter", examples: [] };
    if (acc[k].examples.length < 6) acc[k].examples.push(t.url);
    return acc;
  }, {});

  const foundGA = reqUrls.some((u) => /google-analytics\.com|googletagmanager\.com|gtag\/js|collect\?/i.test(u)) ||
    /gtag\(|googletagmanager\.com|google-analytics\.com/i.test(html);
  const foundFB = reqUrls.some((u) => /connect\.facebook\.net|facebook\.com\/tr|fbevents\.js/i.test(u)) || /fbq\(|fbevents\.js/i.test(html);
  const foundGoogleFonts = reqUrls.some((u) => /fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(u)) || /fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(html);
  const foundYouTube = reqUrls.some((u) => /youtube\.com|ytimg\.com/i.test(u)) || /youtube\.com|ytimg\.com/i.test(html);

  // Forms: detect potential personal-data forms and missing consent hint
  const personalForms = forms.filter((f) => {
    const hasEmail = f.inputs.some((i) => i.type === "email" || /mail/i.test(i.name) || /mail/i.test(i.placeholder));
    const hasName = f.inputs.some((i) => /name|vorname|nachname/i.test(i.name) || /name/i.test(i.placeholder));
    const hasPhone = f.inputs.some((i) => /tel/i.test(i.type) || /telefon|phone|tel/i.test(i.name) || /telefon|phone/i.test(i.placeholder));
    const hasMessage = f.inputs.some((i) => i.tag === "textarea" || /message|nachricht/i.test(i.name) || /nachricht/i.test(i.placeholder));
    return hasEmail || hasName || hasPhone || hasMessage;
  });

  const consentHintPresent =
    textIncludesAny(pageText, ["datenschutz", "privacy"]) &&
    (textIncludesAny(pageText, ["einverstanden", "zustimme", "consent", "agree"]) || !!doc.querySelector("input[type='checkbox']"));

  // Build findings (careful wording: technical observations + "prüfen")
  const findings = [];

  findings.push(
    makeFinding({
      id: "transport_https",
      title: "HTTPS / sichere Übertragung",
      status: finalUrl.protocol === "https:" ? "OK" : "PRÜFEN",
      severity: finalUrl.protocol === "https:" ? "niedrig" : "hoch",
      summary:
        finalUrl.protocol === "https:"
          ? "Die Seite wurde über HTTPS geladen."
          : "Die Seite wurde nicht über HTTPS geladen. Für personenbezogene Daten ist eine verschlüsselte Übertragung in der Praxis in der Regel erforderlich.",
      evidence: [{ type: "url", value: finalUrl.toString() }],
      recommendation:
        finalUrl.protocol === "https:"
          ? "Optional: HSTS und sinnvolle Security-Header ergänzen (siehe weitere Prüfpunkte)."
          : "HTTPS aktivieren und HTTP konsequent auf HTTPS umleiten. Danach Inhalte auf Mixed-Content prüfen.",
    })
  );

  if (finalUrl.protocol === "https:") {
    findings.push(
      makeFinding({
        id: "transport_hsts",
        title: "HSTS (Strict-Transport-Security)",
        status: mainHeaders.strictTransportSecurity ? "OK" : "HINWEIS",
        severity: mainHeaders.strictTransportSecurity ? "niedrig" : "mittel",
        summary: mainHeaders.strictTransportSecurity
          ? "HSTS ist gesetzt."
          : "HSTS wurde nicht erkannt (Header `Strict-Transport-Security`). Das ist ein technischer Hardening-Punkt.",
        evidence: mainHeaders.strictTransportSecurity
          ? [{ type: "header", name: "strict-transport-security", value: mainHeaders.strictTransportSecurity }]
          : [],
        recommendation:
          "HSTS mit angemessener `max-age` und ggf. `includeSubDomains` setzen, wenn alle Subdomains HTTPS unterstützen.",
      })
    );
  }

  findings.push(
    makeFinding({
      id: "legal_privacy_link",
      title: "Link zur Datenschutzerklärung",
      status: hasPrivacyLink ? "OK" : "PRÜFEN",
      severity: hasPrivacyLink ? "niedrig" : "hoch",
      summary: hasPrivacyLink
        ? "Ein Link zur Datenschutzerklärung wurde auf der Seite erkannt."
        : "Es wurde kein klarer Link zur Datenschutzerklärung erkannt (Technik-Heuristik).",
      evidence: hasPrivacyLink
        ? anchors
            .filter((a) => textIncludesAny(a.text, ["datenschutz", "privacy"]) || /datenschutz|privacy/i.test(a.href))
            .slice(0, 5)
            .map((a) => ({ type: "link", text: a.text, href: a.href }))
        : [],
      recommendation:
        "Sicherstellen, dass eine gut sichtbare Datenschutzerklärung verlinkt ist (z. B. Footer) und dass sie die tatsächlich eingesetzten Dienste korrekt beschreibt.",
    })
  );

  findings.push(
    makeFinding({
      id: "legal_imprint_link",
      title: "Link zum Impressum",
      status: hasImprintLink ? "OK" : "PRÜFEN",
      severity: hasImprintLink ? "niedrig" : "hoch",
      summary: hasImprintLink ? "Ein Link zum Impressum wurde erkannt." : "Es wurde kein klarer Link zum Impressum erkannt (Technik-Heuristik).",
      evidence: hasImprintLink
        ? anchors
            .filter((a) => textIncludesAny(a.text, ["impressum", "imprint"]) || /impressum|imprint/i.test(a.href))
            .slice(0, 5)
            .map((a) => ({ type: "link", text: a.text, href: a.href }))
        : [],
      recommendation:
        "Sicherstellen, dass ein Impressum gut sichtbar verlinkt ist (z. B. Footer).",
    })
  );

  findings.push(
    makeFinding({
      id: "consent_banner",
      title: "Cookie-/Consent-Banner (Erkennung)",
      status: cookieKeywordHit ? "OK" : "HINWEIS",
      severity: cookieKeywordHit ? "niedrig" : "mittel",
      summary: cookieKeywordHit
        ? "Es wurden Hinweise auf ein Cookie-/Consent-Banner erkannt."
        : "Es wurden keine klaren Hinweise auf ein Cookie-/Consent-Banner erkannt. Das kann korrekt sein (z. B. keine einwilligungspflichtigen Technologien) oder ein Optimierungspunkt.",
      evidence: cookieKeywordHit ? [{ type: "text", value: "Cookie/Consent Schlüsselwörter oder typische CMP-Container im DOM gefunden." }] : [],
      recommendation:
        "Falls Tracking/Marketing/Personalisierung genutzt wird: Ein Consent-Management mit granularen Auswahlmöglichkeiten und dokumentierter Einwilligung einsetzen. Falls nicht: Transparenz in der Datenschutzerklärung sicherstellen.",
    })
  );

  // Set-Cookie on main response
  if (mainHeaders.setCookie) {
    findings.push(
      makeFinding({
        id: "cookies_set_cookie",
        title: "Cookies vom Server gesetzt (Set-Cookie Header)",
        status: "HINWEIS",
        severity: "mittel",
        summary:
          "Der Server hat beim Laden der Seite Cookies gesetzt (Header `Set-Cookie`). Ob dafür eine Einwilligung erforderlich ist, hängt vom Zweck (z. B. technisch notwendig vs. Tracking) ab.",
        evidence: [{ type: "header", name: "set-cookie", value: String(mainHeaders.setCookie).slice(0, 900) }],
        recommendation:
          "Cookie-Zwecke prüfen (notwendig/Statistik/Marketing). Falls einwilligungspflichtig: Setzen erst nach Einwilligung oder technisch trennen, plus korrekte Beschreibung in Datenschutzerklärung/Cookie-Richtlinie.",
      })
    );
  }

  // Third-party overview
  if (thirdPartyDomains.length === 0) {
    findings.push(
      makeFinding({
        id: "third_party_requests",
        title: "Drittanbieter-Requests",
        status: "OK",
        severity: "niedrig",
        summary: "Es wurden keine eindeutigen Drittanbieter-Requests beim Laden erkannt (Heuristik).",
        evidence: [],
        recommendation: "Bei weiteren Unterseiten/Interaktionen können zusätzliche Requests auftreten; stichprobenartig prüfen.",
      })
    );
  } else {
    const vendorLines = Object.values(thirdPartyByKey).map((v) => `${v.label} (${v.examples.length} Beispiel-URLs)`);
    findings.push(
      makeFinding({
        id: "third_party_requests",
        title: "Drittanbieter-Requests",
        status: "HINWEIS",
        severity: "mittel",
        summary:
          `Beim Laden wurden Requests zu ${thirdPartyDomains.length} externen Domain(s) erkannt. Drittanbieter sind nicht automatisch problematisch, müssen aber typischerweise in der Datenschutzerklärung korrekt beschrieben werden.`,
        evidence: [
          { type: "domains", value: thirdPartyDomains.slice(0, 24) },
          { type: "vendors", value: vendorLines.slice(0, 12) },
        ],
        recommendation:
          "Drittanbieter-Liste gegen Datenschutzerklärung abgleichen, Datenflüsse/Verarbeitungszwecke dokumentieren und (falls nötig) Einwilligung/AV-Verträge/Übermittlungsmechanismen prüfen.",
      })
    );
  }

  if (foundGA) {
    findings.push(
      makeFinding({
        id: "tracking_google_analytics",
        title: "Erkennung: Google Analytics / Tag Manager",
        status: "PRÜFEN",
        severity: "hoch",
        summary:
          "Es wurden technische Hinweise auf Google Analytics/Tag Manager erkannt. Der rechtskonforme Einsatz hängt u. a. von Einwilligung, Konfiguration und Datenübermittlungen ab.",
        evidence: reqUrls
          .filter((u) => /google-analytics\.com|googletagmanager\.com|gtag\/js|collect\?/i.test(u))
          .slice(0, 10)
          .map((u) => ({ type: "request", value: u })),
        recommendation:
          "Nur nach Einwilligung laden (falls erforderlich), IP-Anonymisierung/Server-Side/Consent Mode prüfen, Datenübermittlung transparent machen und vertragliche Grundlagen dokumentieren.",
      })
    );
  }

  if (foundFB) {
    findings.push(
      makeFinding({
        id: "tracking_facebook_pixel",
        title: "Erkennung: Meta/Facebook Pixel",
        status: "PRÜFEN",
        severity: "hoch",
        summary:
          "Es wurden technische Hinweise auf Meta/Facebook Pixel erkannt. Der Einsatz erfordert typischerweise Einwilligung und genaue Dokumentation der Verarbeitung.",
        evidence: reqUrls
          .filter((u) => /connect\.facebook\.net|facebook\.com\/tr|fbevents\.js/i.test(u))
          .slice(0, 10)
          .map((u) => ({ type: "request", value: u })),
        recommendation:
          "Nur nach Einwilligung laden (falls erforderlich), Datenweitergabe/Joint-Controller-Aspekte prüfen, Datenschutzerklärung/Cookie-Liste vollständig halten.",
      })
    );
  }

  if (foundGoogleFonts) {
    findings.push(
      makeFinding({
        id: "thirdparty_google_fonts",
        title: "Erkennung: Google Fonts (remote)",
        status: "PRÜFEN",
        severity: "mittel",
        summary:
          "Es wurden Hinweise auf Google Fonts als Remote-Request erkannt. Dabei kann die IP-Adresse an Google übermittelt werden; ob/wie das zulässig ist hängt vom Setup und Einwilligungen ab.",
        evidence: reqUrls
          .filter((u) => /fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(u))
          .slice(0, 10)
          .map((u) => ({ type: "request", value: u })),
        recommendation:
          "Fonts lokal hosten oder sicherstellen, dass die Nutzung rechtskonform abgedeckt ist (Transparenz/Einwilligung/Verträge je nach Setup).",
      })
    );
  }

  if (foundYouTube) {
    findings.push(
      makeFinding({
        id: "embedded_youtube",
        title: "Erkennung: YouTube-Einbettungen",
        status: "HINWEIS",
        severity: "mittel",
        summary:
          "Es wurden Hinweise auf YouTube-Inhalte erkannt. Einbettungen können Requests zu YouTube/Google auslösen; häufig wird hierfür eine Zwei-Klick-Lösung/Consent eingesetzt.",
        evidence: reqUrls
          .filter((u) => /youtube\.com|ytimg\.com/i.test(u))
          .slice(0, 10)
          .map((u) => ({ type: "request", value: u })),
        recommendation:
          "Einbettungen erst nach Einwilligung laden (falls erforderlich) oder eine Zwei-Klick-Lösung nutzen, plus korrekte Beschreibung in der Datenschutzerklärung.",
      })
    );
  }

  if (personalForms.length > 0) {
    findings.push(
      makeFinding({
        id: "forms_personal_data",
        title: "Formulare mit potenziell personenbezogenen Daten",
        status: consentHintPresent ? "HINWEIS" : "PRÜFEN",
        severity: consentHintPresent ? "mittel" : "hoch",
        summary:
          consentHintPresent
            ? "Es wurden Formulare erkannt; außerdem gibt es Hinweise auf Datenschutzhinweise/Checkboxen. Ob das ausreichend ist, hängt vom konkreten Zweck ab."
            : "Es wurden Formulare erkannt, aber es wurden keine klaren Hinweise auf Datenschutzhinweise/Einwilligungs-Checkboxen gefunden (Heuristik).",
        evidence: personalForms.slice(0, 5).map((f) => ({
          type: "form",
          value: { idx: f.idx, method: f.method, action: f.action, fields: f.inputs.slice(0, 10) },
        })),
        recommendation:
          "Für Formulare Zweck/Rechtsgrundlage prüfen, transparente Hinweise platzieren (Datenschutzlink), und ggf. Einwilligung (z. B. Newsletter) korrekt einholen. Technisch: Datenminimierung und sichere Übertragung sicherstellen.",
      })
    );
  }

  // Security headers (informational)
  findings.push(
    makeFinding({
      id: "security_headers",
      title: "Security-Header (Info)",
      status: "HINWEIS",
      severity: "niedrig",
      summary:
        "Security-Header sind kein DSGVO-Nachweis an sich, können aber Schutzmaßnahmen unterstützen (z. B. gegen Datenabfluss über Browser).",
      evidence: [
        { type: "header", name: "content-security-policy", value: mainHeaders.contentSecurityPolicy || "—" },
        { type: "header", name: "referrer-policy", value: mainHeaders.referrerPolicy || "—" },
        { type: "header", name: "permissions-policy", value: mainHeaders.permissionsPolicy || "—" },
      ],
      recommendation:
        "CSP/Referrer-Policy/Permissions-Policy nach Bedarf härten und auf Kompatibilität testen. Bei Drittanbieter-Skripten besonders sorgfältig abstimmen.",
    })
  );

  const summary = scoreSummary(findings);

  // Close resources
  await page.close().catch(() => {});
  await context.close().catch(() => {});

  return {
    meta: {
      inputUrl: url.toString(),
      finalUrl: finalUrl.toString(),
      title,
      scannedAt: new Date().toISOString(),
      durationMs: end - start,
      httpStatus: mainStatus,
      server: mainHeaders.server || null,
    },
    snapshot: {
      html,
      screenshotBase64,
    },
    network: {
      requestsSample: reqUrls.slice(0, 200),
      thirdPartyDomains,
      thirdPartyByKey,
    },
    findings,
    summary,
    disclaimer:
      "Hinweis: Dies ist eine technische Analyse anhand automatisch erkennbarer Signale. Sie ersetzt keine Rechtsberatung und kann kontextabhängige Anforderungen (z. B. konkrete Zwecke, Verträge, Einwilligungs- und Informationspflichten) nicht abschließend bewerten.",
  };
}

module.exports = { scanWebsite };

