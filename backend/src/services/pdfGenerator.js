const PDFDocument = require('pdfkit');

class PDFService {
  constructor() {
    this.colors = {
      primary: '#2563eb',
      secondary: '#64748b',
      success: '#10b981',
      warning: '#f59e0b',
      danger: '#ef4444',
      info: '#6366f1',
      light: '#f8fafc',
      dark: '#1e293b',
      white: '#ffffff',
      border: '#e2e8f0'
    };
  }

  async generateReport(scanResults) {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margins: { top: 50, bottom: 50, left: 50, right: 50 },
          bufferPages: true
        });

        const chunks = [];
        doc.on('data', chunk => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));

        // Header
        this.drawHeader(doc, scanResults);
        
        // Executive Summary
        this.drawExecutiveSummary(doc, scanResults);
        
        // Score Section
        this.drawScoreSection(doc, scanResults);
        
        // Categories
        this.drawCategories(doc, scanResults);
        
        // Legal References
        this.drawLegalReferences(doc);
        
        // Footer on all pages
        const pageCount = doc.bufferedPageRange().count;
        for (let i = 0; i < pageCount; i++) {
          doc.switchToPage(i);
          this.drawFooter(doc, i + 1, pageCount, scanResults);
        }

        doc.end();
      } catch (error) {
        reject(error);
      }
    });
  }

  drawHeader(doc, scanResults) {
    // Background header bar
    doc.rect(0, 0, doc.page.width, 120)
       .fill(this.colors.primary);

    // Title
    doc.fillColor(this.colors.white)
       .fontSize(28)
       .font('Helvetica-Bold')
       .text('DSGVO Compliance Report', 50, 35);

    // Subtitle with URL
    doc.fontSize(12)
       .font('Helvetica')
       .text(`Website-Analyse: ${scanResults.url}`, 50, 70);

    // Date
    const scanDate = new Date(scanResults.scanDate).toLocaleDateString('de-DE', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    doc.text(`Erstellt am: ${scanDate}`, 50, 90);

    doc.moveDown(4);
  }

  drawExecutiveSummary(doc, scanResults) {
    doc.y = 140;
    
    doc.fillColor(this.colors.dark)
       .fontSize(18)
       .font('Helvetica-Bold')
       .text('Zusammenfassung', 50);

    doc.moveDown(0.5);

    // Summary box
    const boxY = doc.y;
    const boxHeight = 80;
    
    doc.rect(50, boxY, doc.page.width - 100, boxHeight)
       .fill(this.colors.light);

    doc.fillColor(this.colors.dark)
       .fontSize(11)
       .font('Helvetica')
       .text(scanResults.gradeDescription || 'Keine Bewertung verfügbar.', 65, boxY + 15, {
         width: doc.page.width - 130
       });

    // Summary stats
    const statsY = boxY + 45;
    const statWidth = (doc.page.width - 130) / 3;

    // Passed
    doc.fillColor(this.colors.success)
       .fontSize(20)
       .font('Helvetica-Bold')
       .text(scanResults.summary.passed.toString(), 65, statsY);
    doc.fillColor(this.colors.secondary)
       .fontSize(9)
       .font('Helvetica')
       .text('Bestanden', 65, statsY + 22);

    // Warnings
    doc.fillColor(this.colors.warning)
       .fontSize(20)
       .font('Helvetica-Bold')
       .text(scanResults.summary.warnings.toString(), 65 + statWidth, statsY);
    doc.fillColor(this.colors.secondary)
       .fontSize(9)
       .font('Helvetica')
       .text('Warnungen', 65 + statWidth, statsY + 22);

    // Failed
    doc.fillColor(this.colors.danger)
       .fontSize(20)
       .font('Helvetica-Bold')
       .text(scanResults.summary.failed.toString(), 65 + statWidth * 2, statsY);
    doc.fillColor(this.colors.secondary)
       .fontSize(9)
       .font('Helvetica')
       .text('Fehlgeschlagen', 65 + statWidth * 2, statsY + 22);

    doc.y = boxY + boxHeight + 20;
  }

  drawScoreSection(doc, scanResults) {
    const scoreY = doc.y;
    
    // Score circle
    const circleX = 110;
    const circleY = scoreY + 50;
    const radius = 40;

    // Background circle
    doc.circle(circleX, circleY, radius)
       .lineWidth(8)
       .stroke(this.colors.border);

    // Score circle with color based on grade
    let scoreColor = this.colors.success;
    if (scanResults.overallScore < 60) scoreColor = this.colors.danger;
    else if (scanResults.overallScore < 75) scoreColor = this.colors.warning;

    // Draw arc for score percentage
    const endAngle = (scanResults.overallScore / 100) * 360;
    doc.save();
    doc.circle(circleX, circleY, radius)
       .lineWidth(8)
       .stroke(scoreColor);
    doc.restore();

    // Score text
    doc.fillColor(this.colors.dark)
       .fontSize(24)
       .font('Helvetica-Bold')
       .text(scanResults.overallScore.toString(), circleX - 20, circleY - 12, { width: 40, align: 'center' });
    doc.fontSize(10)
       .font('Helvetica')
       .text('%', circleX + 15, circleY - 8);

    // Grade
    doc.fillColor(scoreColor)
       .fontSize(32)
       .font('Helvetica-Bold')
       .text(`Note: ${scanResults.grade}`, 180, scoreY + 25);

    doc.fillColor(this.colors.secondary)
       .fontSize(11)
       .font('Helvetica')
       .text('DSGVO-Compliance-Score', 180, scoreY + 65);

    doc.y = scoreY + 120;
  }

  drawCategories(doc, scanResults) {
    for (const category of scanResults.categories) {
      // Check if we need a new page
      if (doc.y > doc.page.height - 200) {
        doc.addPage();
        doc.y = 50;
      }

      // Category header
      doc.fillColor(this.colors.primary)
         .fontSize(14)
         .font('Helvetica-Bold')
         .text(`${category.icon} ${category.name}`, 50, doc.y);

      doc.moveDown(0.5);

      // Category border
      doc.moveTo(50, doc.y)
         .lineTo(doc.page.width - 50, doc.y)
         .lineWidth(1)
         .stroke(this.colors.border);

      doc.moveDown(0.5);

      // Checks
      for (const check of category.checks) {
        if (doc.y > doc.page.height - 100) {
          doc.addPage();
          doc.y = 50;
        }

        // Status indicator
        let statusColor, statusText, statusIcon;
        switch (check.status) {
          case 'passed':
            statusColor = this.colors.success;
            statusText = 'OK';
            statusIcon = '✓';
            break;
          case 'warning':
            statusColor = this.colors.warning;
            statusText = 'Warnung';
            statusIcon = '⚠';
            break;
          case 'failed':
            statusColor = this.colors.danger;
            statusText = 'Fehler';
            statusIcon = '✗';
            break;
          default:
            statusColor = this.colors.info;
            statusText = 'Info';
            statusIcon = 'ℹ';
        }

        // Status badge
        const badgeX = 50;
        const badgeY = doc.y;
        doc.rect(badgeX, badgeY, 60, 18)
           .fill(statusColor);
        doc.fillColor(this.colors.white)
           .fontSize(9)
           .font('Helvetica-Bold')
           .text(statusText, badgeX + 5, badgeY + 4, { width: 50, align: 'center' });

        // Check name
        doc.fillColor(this.colors.dark)
           .fontSize(11)
           .font('Helvetica-Bold')
           .text(check.name, 120, badgeY + 2);

        doc.moveDown(0.8);

        // Description
        doc.fillColor(this.colors.secondary)
           .fontSize(10)
           .font('Helvetica')
           .text(check.description, 50, doc.y, { width: doc.page.width - 100 });

        doc.moveDown(0.3);

        // Recommendation if exists
        if (check.recommendation) {
          doc.fillColor(this.colors.info)
             .fontSize(9)
             .font('Helvetica-Oblique')
             .text(`→ ${check.recommendation}`, 50, doc.y, { width: doc.page.width - 100 });
          doc.moveDown(0.3);
        }

        // Legal reference if exists
        if (check.legal) {
          doc.fillColor(this.colors.secondary)
             .fontSize(8)
             .font('Helvetica')
             .text(`Rechtsgrundlage: ${check.legal}`, 50, doc.y, { width: doc.page.width - 100 });
          doc.moveDown(0.3);
        }

        // Details if exists
        if (check.details && Array.isArray(check.details)) {
          for (const detail of check.details.slice(0, 5)) {
            if (typeof detail === 'object') {
              doc.fillColor(this.colors.dark)
                 .fontSize(9)
                 .font('Helvetica')
                 .text(`• ${detail.service}: ${detail.description}`, 60, doc.y, { width: doc.page.width - 120 });
              doc.moveDown(0.2);
            } else {
              doc.fillColor(this.colors.dark)
                 .fontSize(9)
                 .font('Helvetica')
                 .text(`• ${detail}`, 60, doc.y, { width: doc.page.width - 120 });
              doc.moveDown(0.2);
            }
          }
          if (check.details.length > 5) {
            doc.text(`... und ${check.details.length - 5} weitere`, 60, doc.y);
            doc.moveDown(0.2);
          }
        }

        doc.moveDown(0.8);
      }

      doc.moveDown(0.5);
    }
  }

  drawLegalReferences(doc) {
    if (doc.y > doc.page.height - 250) {
      doc.addPage();
      doc.y = 50;
    }

    doc.fillColor(this.colors.primary)
       .fontSize(14)
       .font('Helvetica-Bold')
       .text('📚 Wichtige Rechtsgrundlagen', 50, doc.y);

    doc.moveDown(0.5);

    const legalRefs = [
      { law: 'DSGVO Art. 6', desc: 'Rechtmäßigkeit der Verarbeitung - Definiert die zulässigen Rechtsgrundlagen für die Datenverarbeitung' },
      { law: 'DSGVO Art. 7', desc: 'Bedingungen für die Einwilligung - Einwilligung muss freiwillig, spezifisch, informiert und eindeutig sein' },
      { law: 'DSGVO Art. 13 & 14', desc: 'Informationspflichten - Betroffene müssen über die Datenverarbeitung informiert werden' },
      { law: 'DSGVO Art. 32', desc: 'Sicherheit der Verarbeitung - Angemessene technische und organisatorische Maßnahmen' },
      { law: 'DSGVO Art. 44 ff.', desc: 'Übermittlung in Drittländer - Besondere Voraussetzungen für Datentransfers außerhalb der EU' },
      { law: '§ 25 TTDSG', desc: 'Schutz der Privatsphäre bei Endeinrichtungen - Regelt Cookies und ähnliche Technologien' },
      { law: '§ 5 TMG', desc: 'Impressumspflicht - Pflichtangaben für geschäftsmäßige Online-Dienste' }
    ];

    doc.fillColor(this.colors.secondary)
       .fontSize(9)
       .font('Helvetica');

    for (const ref of legalRefs) {
      doc.font('Helvetica-Bold')
         .text(ref.law, 50, doc.y, { continued: true })
         .font('Helvetica')
         .text(`: ${ref.desc}`, { width: doc.page.width - 100 });
      doc.moveDown(0.4);
    }
  }

  drawFooter(doc, pageNumber, totalPages, scanResults) {
    const footerY = doc.page.height - 40;
    
    doc.fillColor(this.colors.secondary)
       .fontSize(8)
       .font('Helvetica')
       .text(
         `DSGVO Scanner Report | ${scanResults.url} | Seite ${pageNumber} von ${totalPages}`,
         50,
         footerY,
         { width: doc.page.width - 100, align: 'center' }
       );

    doc.text(
      'Dieser Report ersetzt keine rechtliche Beratung. Bei Fragen wenden Sie sich an einen Datenschutzbeauftragten.',
      50,
      footerY + 12,
      { width: doc.page.width - 100, align: 'center' }
    );
  }
}

module.exports = PDFService;
