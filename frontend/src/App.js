import React, { useState } from 'react';
import './index.css';
import Scanner from './components/Scanner';
import Results from './components/Results';

function App() {
  const [scanResults, setScanResults] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  // Check if running in iframe
  const isIframe = window.self !== window.top;

  const handleScan = async (url) => {
    setIsLoading(true);
    setError(null);
    setScanResults(null);

    try {
      const apiUrl = process.env.REACT_APP_API_URL || 'http://localhost:3001';
      const response = await fetch(`${apiUrl}/api/scan`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ url }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Fehler beim Scannen der Website');
      }

      const results = await response.json();
      setScanResults(results);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownloadPDF = async () => {
    if (!scanResults) return;

    try {
      const apiUrl = process.env.REACT_APP_API_URL || 'http://localhost:3001';
      const response = await fetch(`${apiUrl}/api/scan/pdf`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ scanResults }),
      });

      if (!response.ok) {
        throw new Error('Fehler beim Erstellen des PDF-Reports');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `DSGVO-Report-${new Date().toISOString().split('T')[0]}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReset = () => {
    setScanResults(null);
    setError(null);
  };

  return (
    <div className={`app ${isIframe ? 'iframe-mode' : ''}`}>
      <div className="container">
        <header className="header">
          <h1>🔍 DSGVO Scanner</h1>
          <p>Prüfen Sie Ihre Website auf DSGVO-Konformität</p>
        </header>

        <Scanner 
          onScan={handleScan} 
          isLoading={isLoading} 
          onReset={handleReset}
          hasResults={!!scanResults}
        />

        {isLoading && (
          <div className="scanner-card fade-in">
            <div className="loading-container">
              <div className="spinner"></div>
              <p className="loading-text">Website wird analysiert...</p>
              <p className="loading-subtext">
                Dies kann bis zu 30 Sekunden dauern, da die Seite vollständig geladen wird.
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="scanner-card fade-in">
            <div className="error-message">
              <strong>Fehler:</strong> {error}
            </div>
          </div>
        )}

        {scanResults && (
          <Results 
            results={scanResults} 
            onDownloadPDF={handleDownloadPDF}
          />
        )}

        <footer className="footer">
          <p>
            Dieser Scanner ersetzt keine rechtliche Beratung. 
            Bei Fragen zur DSGVO-Konformität wenden Sie sich an einen Datenschutzbeauftragten.
          </p>
        </footer>
      </div>
    </div>
  );
}

export default App;
