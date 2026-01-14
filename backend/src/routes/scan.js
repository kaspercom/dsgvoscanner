const express = require('express');
const router = express.Router();
const ScannerService = require('../services/scanner');
const PDFService = require('../services/pdfGenerator');

// Scan a website
router.post('/', async (req, res) => {
  try {
    const { url } = req.body;
    
    if (!url) {
      return res.status(400).json({ error: 'URL ist erforderlich' });
    }

    // Validate URL
    let validUrl;
    try {
      validUrl = new URL(url.startsWith('http') ? url : `https://${url}`);
    } catch (e) {
      return res.status(400).json({ error: 'Ungültige URL' });
    }

    console.log(`🔍 Starte Scan für: ${validUrl.href}`);
    
    const scanner = new ScannerService();
    const results = await scanner.scan(validUrl.href);
    
    res.json(results);
  } catch (error) {
    console.error('Scan-Fehler:', error);
    res.status(500).json({ error: 'Fehler beim Scannen der Website: ' + error.message });
  }
});

// Generate PDF report
router.post('/pdf', async (req, res) => {
  try {
    const { scanResults } = req.body;
    
    if (!scanResults) {
      return res.status(400).json({ error: 'Scan-Ergebnisse sind erforderlich' });
    }

    const pdfService = new PDFService();
    const pdfBuffer = await pdfService.generateReport(scanResults);
    
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="DSGVO-Report-${Date.now()}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('PDF-Fehler:', error);
    res.status(500).json({ error: 'Fehler beim Erstellen des PDF-Reports' });
  }
});

module.exports = router;
