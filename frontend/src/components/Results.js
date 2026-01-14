import React, { useState } from 'react';

function Results({ results, onDownloadPDF }) {
  const [expandedCategories, setExpandedCategories] = useState(
    results.categories.map((_, i) => i === 0) // First category expanded by default
  );
  const [isPdfLoading, setIsPdfLoading] = useState(false);

  const toggleCategory = (index) => {
    setExpandedCategories(prev => {
      const newState = [...prev];
      newState[index] = !newState[index];
      return newState;
    });
  };

  const handlePdfDownload = async () => {
    setIsPdfLoading(true);
    try {
      await onDownloadPDF();
    } finally {
      setIsPdfLoading(false);
    }
  };

  const getScoreColor = (score) => {
    if (score >= 75) return 'var(--success)';
    if (score >= 50) return 'var(--warning)';
    return 'var(--danger)';
  };

  const circumference = 2 * Math.PI * 60;
  const offset = circumference - (results.overallScore / 100) * circumference;

  return (
    <div className="results-container fade-in">
      {/* Header */}
      <div className="results-header">
        <h2 className="results-title">Scan-Ergebnisse</h2>
        <p className="results-url">{results.url}</p>
      </div>

      {/* Score Section */}
      <div className="score-section">
        <div className="score-circle">
          <svg width="150" height="150" viewBox="0 0 150 150">
            <circle
              className="score-circle-bg"
              cx="75"
              cy="75"
              r="60"
            />
            <circle
              className="score-circle-progress"
              cx="75"
              cy="75"
              r="60"
              stroke={getScoreColor(results.overallScore)}
              strokeDasharray={circumference}
              strokeDashoffset={offset}
            />
          </svg>
          <div className="score-value">
            <div className="score-number" style={{ color: getScoreColor(results.overallScore) }}>
              {results.overallScore}
            </div>
            <div className="score-percent">Punkte</div>
          </div>
        </div>

        <div className="score-info">
          <div className={`grade-badge grade-${results.grade}`}>
            <span className="grade-letter">{results.grade}</span>
            <span className="grade-text">
              {results.grade === 'A' && 'Sehr gut'}
              {results.grade === 'B' && 'Gut'}
              {results.grade === 'C' && 'Befriedigend'}
              {results.grade === 'D' && 'Ausreichend'}
              {results.grade === 'F' && 'Mangelhaft'}
            </span>
          </div>
          <p className="score-description">{results.gradeDescription}</p>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="summary-stats">
        <div className="stat-item passed">
          <span className="stat-icon">✓</span>
          <div>
            <div className="stat-value">{results.summary.passed}</div>
            <div className="stat-label">Bestanden</div>
          </div>
        </div>
        <div className="stat-item warnings">
          <span className="stat-icon">⚠</span>
          <div>
            <div className="stat-value">{results.summary.warnings}</div>
            <div className="stat-label">Warnungen</div>
          </div>
        </div>
        <div className="stat-item failed">
          <span className="stat-icon">✗</span>
          <div>
            <div className="stat-value">{results.summary.failed}</div>
            <div className="stat-label">Fehlgeschlagen</div>
          </div>
        </div>
      </div>

      {/* Categories */}
      <div className="categories">
        {results.categories.map((category, categoryIndex) => (
          <div key={categoryIndex} className="category">
            <div 
              className="category-header"
              onClick={() => toggleCategory(categoryIndex)}
            >
              <span className="category-icon">{category.icon}</span>
              <span className="category-name">{category.name}</span>
              <span className={`category-toggle ${expandedCategories[categoryIndex] ? 'open' : ''}`}>
                ▼
              </span>
            </div>
            
            {expandedCategories[categoryIndex] && (
              <div className="category-content">
                {category.checks.map((check, checkIndex) => (
                  <div key={checkIndex} className="check-item">
                    <div className="check-header">
                      <span className={`status-badge ${check.status}`}>
                        {check.status === 'passed' && '✓ OK'}
                        {check.status === 'warning' && '⚠ Warnung'}
                        {check.status === 'failed' && '✗ Fehler'}
                        {check.status === 'info' && 'ℹ Info'}
                      </span>
                      <span className="check-name">{check.name}</span>
                    </div>
                    
                    <p className="check-description">{check.description}</p>
                    
                    {check.recommendation && (
                      <div className="check-recommendation">
                        <span>💡</span>
                        <span>{check.recommendation}</span>
                      </div>
                    )}
                    
                    {check.legal && (
                      <p className="check-legal">📚 {check.legal}</p>
                    )}

                    {check.details && (
                      <div className="check-details">
                        <h5>Details:</h5>
                        {Array.isArray(check.details) ? (
                          <ul>
                            {check.details.slice(0, 10).map((detail, i) => (
                              <li key={i}>
                                {typeof detail === 'object' 
                                  ? `${detail.service}: ${detail.description}`
                                  : detail
                                }
                              </li>
                            ))}
                            {check.details.length > 10 && (
                              <li style={{ fontStyle: 'italic', color: 'var(--secondary)' }}>
                                ... und {check.details.length - 10} weitere
                              </li>
                            )}
                          </ul>
                        ) : (
                          <p>{JSON.stringify(check.details)}</p>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}

        {/* PDF Download Button */}
        <button 
          className="pdf-button"
          onClick={handlePdfDownload}
          disabled={isPdfLoading}
        >
          {isPdfLoading ? (
            <>
              <span className="spinner" style={{ width: 20, height: 20, borderWidth: 2, borderTopColor: 'white' }}></span>
              PDF wird erstellt...
            </>
          ) : (
            <>
              <span>📄</span>
              PDF-Report herunterladen
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export default Results;
