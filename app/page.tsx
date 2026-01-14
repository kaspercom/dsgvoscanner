'use client';

import { useState } from 'react';
import { Search, FileText, CheckCircle, AlertTriangle, XCircle, Loader2 } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export default function Home() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url) return;
    
    // Normalize URL
    let scanUrl = url;
    if (!scanUrl.startsWith('http')) {
      scanUrl = 'https://' + scanUrl;
    }

    setLoading(true);
    setError('');
    setResult(null);

    try {
      const response = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: scanUrl }),
      });

      if (!response.ok) {
        throw new Error('Scan failed');
      }

      const data = await response.json();
      setResult(data);
    } catch (err) {
      setError('Ein Fehler ist aufgetreten. Bitte überprüfen Sie die URL und versuchen Sie es erneut.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const downloadPdf = () => {
    if (!result) return;
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    
    // Header
    doc.setFillColor(37, 99, 235); // Blue 600
    doc.rect(0, 0, pageWidth, 40, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.setFont('helvetica', 'bold');
    doc.text('DSGVO Audit Report', 20, 25);
    
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Generiert am: ${new Date().toLocaleDateString('de-DE')}`, 20, 35);
    doc.text(`URL: ${result.url}`, pageWidth - 20, 35, { align: 'right' });

    // Summary
    let y = 60;
    doc.setTextColor(0, 0, 0);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('Zusammenfassung', 20, 50);

    const summaryData = [
      ['Prüfung', 'Status', 'Details'],
      ['SSL Verschlüsselung', result.ssl ? 'OK' : 'FEHLER', result.ssl ? 'Aktiviert' : 'Nicht sicher'],
      ['Cookie Banner', result.cookieBanner ? 'OK' : 'WARNUNG', result.cookieBanner ? 'Gefunden' : 'Nicht gefunden/Überprüfen'],
      ['Impressum', result.impressum ? 'OK' : 'FEHLER', result.impressum ? 'Gefunden' : 'Fehlt'],
      ['Datenschutzerklärung', result.privacy ? 'OK' : 'FEHLER', result.privacy ? 'Gefunden' : 'Fehlt'],
      ['Google Fonts (Lokal)', !result.googleFonts ? 'OK' : 'WARNUNG', !result.googleFonts ? 'Konform' : 'Werden von Google geladen'],
    ];

    autoTable(doc, {
      startY: 55,
      head: [summaryData[0]],
      body: summaryData.slice(1),
      theme: 'grid',
      headStyles: { fillColor: [37, 99, 235] },
      styles: { fontSize: 10, cellPadding: 5 },
      columnStyles: {
        0: { fontStyle: 'bold' },
        1: { fontStyle: 'bold' } // We can colorize this manually later if needed
      },
      didParseCell: function(data) {
        if (data.section === 'body' && data.column.index === 1) {
            if (data.cell.raw === 'OK') {
                data.cell.styles.textColor = [0, 150, 0];
            } else if (data.cell.raw === 'FEHLER') {
                 data.cell.styles.textColor = [200, 0, 0];
            } else {
                 data.cell.styles.textColor = [200, 150, 0];
            }
        }
      }
    });

    y = (doc as any).lastAutoTable.finalY + 20;

    // Detailed Findings
    doc.setFontSize(14);
    doc.text('Detaillierte Analyse', 20, y);
    y += 10;

    // Trackers
    if (result.trackers && result.trackers.length > 0) {
        doc.setFontSize(11);
        doc.setFont('helvetica', 'bold');
        doc.text('Gefundene Tracker / Externe Dienste:', 20, y);
        y += 7;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        result.trackers.forEach((tracker: string) => {
            doc.text(`• ${tracker}`, 25, y);
            y += 5;
        });
        y += 5;
    }

    // Google Fonts Warning
    if (result.googleFonts) {
        doc.setFontSize(11);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(200, 100, 0);
        doc.text('⚠️ Google Fonts Warnung', 20, y);
        y += 7;
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        const text = 'Die Website lädt Schriftarten direkt von Google-Servern. Dies überträgt die IP-Adresse der Besucher an Google (USA) ohne vorherige Einwilligung. Empfehlung: Binden Sie die Schriftarten lokal auf Ihrem Server ein.';
        const splitText = doc.splitTextToSize(text, pageWidth - 40);
        doc.text(splitText, 20, y);
        y += splitText.length * 5 + 10;
    }

    // Cookies
    if (result.cookies && result.cookies.length > 0) {
        doc.setFontSize(11);
        doc.setFont('helvetica', 'bold');
        doc.text(`Gefundene Cookies (${result.cookies.length}):`, 20, y);
        y += 7;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        // Only show first 10 cookies to save space
        result.cookies.slice(0, 10).forEach((cookie: string) => {
            doc.text(`• ${cookie}`, 25, y);
            y += 5;
        });
        if (result.cookies.length > 10) {
            doc.text(`... und ${result.cookies.length - 10} weitere.`, 25, y);
             y += 5;
        }
        y += 5;
    }
    
    // Disclaimer
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    const disclaimer = "Hinweis: Dieser Bericht wurde automatisch erstellt und stellt keine Rechtsberatung dar. Die Ergebnisse basieren auf einer technischen Analyse zum Zeitpunkt des Scans.";
    doc.text(disclaimer, 20, pageHeight - 10);

    doc.save('dsgvo-report.pdf');
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 font-sans">
      <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-blue-600 text-white p-2 rounded-lg">
              <FileText size={24} />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-gray-900">DSGVO Scanner</h1>
          </div>
          <div className="text-sm text-gray-500 hidden sm:block">
            Automatische DSGVO-Analyse
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 mb-8">
          <h2 className="text-2xl font-bold mb-2 text-center">Ist Ihre Website DSGVO-konform?</h2>
          <p className="text-gray-500 text-center mb-8">Geben Sie Ihre URL ein, um einen detaillierten Bericht zu erhalten.</p>
          
          <form onSubmit={handleScan} className="max-w-xl mx-auto">
            <div className="relative flex items-center">
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="beispiel.de"
                className="w-full pl-4 pr-12 py-4 rounded-xl border-2 border-gray-200 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all text-lg"
              />
              <button
                type="submit"
                disabled={loading}
                className="absolute right-2 bg-blue-600 hover:bg-blue-700 text-white p-2.5 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? <Loader2 className="animate-spin" size={24} /> : <Search size={24} />}
              </button>
            </div>
            {error && <p className="text-red-500 mt-2 text-center text-sm">{error}</p>}
          </form>
        </div>

        {result && (
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h3 className="text-xl font-bold">Analyse-Ergebnisse</h3>
              <button
                onClick={downloadPdf}
                className="flex items-center gap-2 bg-gray-900 hover:bg-gray-800 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              >
                <FileText size={18} />
                PDF Bericht herunterladen
              </button>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <ResultCard 
                title="SSL Verschlüsselung" 
                status={result.ssl ? 'success' : 'error'} 
                description={result.ssl ? 'Die Website nutzt eine sichere HTTPS-Verbindung.' : 'Keine sichere Verbindung gefunden.'}
              />
              <ResultCard 
                title="Cookie Banner" 
                status={result.cookieBanner ? 'success' : 'warning'} 
                description={result.cookieBanner ? 'Ein Cookie-Banner wurde erkannt.' : 'Kein offensichtlicher Cookie-Banner gefunden. (Überprüfung erforderlich)'}
              />
              <ResultCard 
                title="Impressum" 
                status={result.impressum ? 'success' : 'error'} 
                description={result.impressum ? 'Link zum Impressum gefunden.' : 'Kein Link zum Impressum gefunden.'}
              />
              <ResultCard 
                title="Datenschutzerklärung" 
                status={result.privacy ? 'success' : 'error'} 
                description={result.privacy ? 'Link zur Datenschutzerklärung gefunden.' : 'Keine Datenschutzerklärung gefunden.'}
              />
              <ResultCard 
                title="Google Fonts" 
                status={result.googleFonts ? 'warning' : 'success'} 
                description={result.googleFonts ? 'Google Fonts werden von Google-Servern geladen (Datenschutzrisiko).' : 'Keine Google Fonts von Google-Servern erkannt.'}
              />
              <ResultCard 
                title="Externe Tracker" 
                status={result.trackers?.length > 0 ? 'warning' : 'success'} 
                description={result.trackers?.length > 0 ? `${result.trackers.length} Tracker gefunden: ${result.trackers.join(', ')}` : 'Keine offensichtlichen Tracker gefunden.'}
              />
            </div>

            {result.trackers?.length > 0 && (
                <div className="bg-white p-6 rounded-xl border border-gray-100 shadow-sm">
                    <h4 className="font-semibold mb-3">Gefundene externe Dienste:</h4>
                    <ul className="list-disc pl-5 text-sm text-gray-700 space-y-1">
                        {result.trackers.map((t: string) => <li key={t}>{t}</li>)}
                    </ul>
                </div>
            )}
            
             <div className="bg-blue-50 border border-blue-100 rounded-xl p-6 text-sm text-blue-800">
                <strong>Hinweis:</strong> Dieser Scan ist eine automatisierte technische Analyse und stellt keine Rechtsberatung dar. Ein "Grüner Haken" bedeutet nicht zwingend vollständige Rechtssicherheit.
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function ResultCard({ title, status, description }: { title: string; status: 'success' | 'warning' | 'error'; description: string }) {
  const icons = {
    success: <CheckCircle className="text-green-500" size={24} />,
    warning: <AlertTriangle className="text-yellow-500" size={24} />,
    error: <XCircle className="text-red-500" size={24} />,
  };

  const bgColors = {
    success: 'bg-white border-green-100',
    warning: 'bg-white border-yellow-100',
    error: 'bg-white border-red-100',
  };

  return (
    <div className={twMerge('p-6 rounded-xl border shadow-sm flex items-start gap-4', bgColors[status])}>
      <div className="shrink-0">{icons[status]}</div>
      <div>
        <h4 className="font-semibold text-gray-900 mb-1">{title}</h4>
        <p className="text-sm text-gray-600 leading-relaxed">{description}</p>
      </div>
    </div>
  );
}
