const path = require("path");
const express = require("express");
const compression = require("compression");
const { z } = require("zod");
const { v4: uuidv4 } = require("uuid");

const { scanWebsite } = require("./scan");
const { renderReportHtml, renderReportPdf } = require("./reportTemplate");
const { renderSnapshotHtml } = require("./snapshotTemplate");

const app = express();
app.disable("x-powered-by");

app.use(compression());
app.use(express.json({ limit: "1mb" }));

// In-memory storage (MVP). For production, replace with a DB.
const scans = new Map(); // id -> { createdAt, inputUrl, result }

const ScanRequestSchema = z.object({
  url: z
    .string()
    .trim()
    .min(1)
    .refine((u) => /^https?:\/\//i.test(u), "URL muss mit http:// oder https:// beginnen."),
});

app.use("/assets", express.static(path.join(__dirname, "..", "public"), { etag: true }));

app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

app.get("/embed", (_req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "embed.html"));
});

app.post("/api/scan", async (req, res) => {
  const parsed = ScanRequestSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({
      error: "Ungültige Eingabe",
      details: parsed.error.flatten(),
    });
  }

  const inputUrl = parsed.data.url;
  const id = uuidv4();
  const createdAt = new Date().toISOString();

  try {
    const result = await scanWebsite(inputUrl);
    scans.set(id, { createdAt, inputUrl, result });
    return res.json({ id });
  } catch (err) {
    return res.status(500).json({
      error: "Scan fehlgeschlagen",
      message: err && err.message ? String(err.message) : "Unbekannter Fehler",
    });
  }
});

app.get("/api/report/:id", (req, res) => {
  const scan = scans.get(req.params.id);
  if (!scan) return res.status(404).json({ error: "Nicht gefunden" });
  return res.json(scan);
});

app.get("/report/:id", (req, res) => {
  const scan = scans.get(req.params.id);
  if (!scan) return res.status(404).send("Nicht gefunden");
  const html = renderReportHtml({
    id: req.params.id,
    createdAt: scan.createdAt,
    inputUrl: scan.inputUrl,
    result: scan.result,
  });
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.send(html);
});

app.get("/report/:id.pdf", async (req, res) => {
  const scan = scans.get(req.params.id);
  if (!scan) return res.status(404).send("Nicht gefunden");
  try {
    const pdfBuffer = await renderReportPdf({
      id: req.params.id,
      createdAt: scan.createdAt,
      inputUrl: scan.inputUrl,
      result: scan.result,
    });
    res.setHeader("content-type", "application/pdf");
    res.setHeader("content-disposition", `inline; filename="dsgvo-report-${req.params.id}.pdf"`);
    res.send(pdfBuffer);
  } catch (err) {
    res.status(500).send(err && err.message ? String(err.message) : "PDF-Export fehlgeschlagen");
  }
});

app.get("/view/:id", (req, res) => {
  const scan = scans.get(req.params.id);
  if (!scan) return res.status(404).send("Nicht gefunden");
  const html = renderSnapshotHtml({
    id: req.params.id,
    createdAt: scan.createdAt,
    inputUrl: scan.inputUrl,
    result: scan.result,
  });
  res.setHeader("content-type", "text/html; charset=utf-8");
  res.send(html);
});

// Static files (JS/CSS)
app.get("/app.js", (_req, res) => res.sendFile(path.join(__dirname, "..", "public", "app.js")));
app.get("/styles.css", (_req, res) => res.sendFile(path.join(__dirname, "..", "public", "styles.css")));
app.get("/report.css", (_req, res) => res.sendFile(path.join(__dirname, "..", "public", "report.css")));
app.get("/snapshot.js", (_req, res) => res.sendFile(path.join(__dirname, "..", "public", "snapshot.js")));

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
app.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`DSGVO-Scanner läuft: http://localhost:${PORT}`);
});

