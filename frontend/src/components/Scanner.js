import React, { useState } from 'react';

function Scanner({ onScan, isLoading, onReset, hasResults }) {
  const [url, setUrl] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (url.trim()) {
      onScan(url.trim());
    }
  };

  const handleNewScan = () => {
    setUrl('');
    onReset();
  };

  return (
    <div className="scanner-card fade-in">
      <form onSubmit={handleSubmit}>
        <div className="url-input-container">
          <input
            type="text"
            className="url-input"
            placeholder="Website-URL eingeben (z.B. www.beispiel.de)"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={isLoading}
          />
          {hasResults ? (
            <button
              type="button"
              className="scan-button"
              onClick={handleNewScan}
              style={{ background: 'linear-gradient(135deg, #64748b 0%, #475569 100%)' }}
            >
              <span>🔄</span>
              Neuer Scan
            </button>
          ) : (
            <button
              type="submit"
              className="scan-button"
              disabled={isLoading || !url.trim()}
            >
              {isLoading ? (
                <>
                  <span className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }}></span>
                  Scanne...
                </>
              ) : (
                <>
                  <span>🔍</span>
                  Website scannen
                </>
              )}
            </button>
          )}
        </div>
      </form>
      
      <div style={{ 
        display: 'flex', 
        gap: '15px', 
        flexWrap: 'wrap',
        justifyContent: 'center',
        marginTop: '15px',
        fontSize: '0.9rem',
        color: 'var(--secondary)'
      }}>
        <span>✓ SSL-Prüfung</span>
        <span>✓ Cookie-Analyse</span>
        <span>✓ Datenschutzerklärung</span>
        <span>✓ Third-Party-Services</span>
        <span>✓ Tracking-Erkennung</span>
      </div>
    </div>
  );
}

export default Scanner;
