import React, { useEffect, useMemo, useState } from 'react';
import { getWordCounts } from '../../lib/api';
import type { WordCounts } from '../../lib/regions';
import { countWords, rankLanguages } from '../../lib/stats';
import type { LanguageMode } from '../../types/types';
import VerticalBarChart from '../features/graphs/VerticalBarChart';
import { useEscapeKey } from '../../hooks/useEscapeKey';

interface StatsPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const StatsPanel: React.FC<StatsPanelProps> = ({ isOpen, onClose }) => {
  const [counts, setCounts] = useState<WordCounts | null>(null);
  const [failed, setFailed] = useState(false);
  const [displayMode, setDisplayMode] = useState<LanguageMode>('origin');
  const activeData = useMemo(() => (counts ? rankLanguages(counts[displayMode]) : []), [counts, displayMode]);

  useEscapeKey(isOpen, onClose);

  useEffect(() => {
    if (!isOpen || counts) return;
    setFailed(false);
    getWordCounts()
      .then(setCounts)
      .catch((error) => {
        console.error('Stats fetch error:', error);
        setFailed(true);
      });
  }, [isOpen, counts]);

  // --- STYLES ---

  const overlayStyle: React.CSSProperties = {
    position: 'fixed',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'transparent',
    zIndex: 1100,
    pointerEvents: isOpen ? 'auto' : 'none',
  };

  const panelStyle: React.CSSProperties = {
    position: 'fixed',
    bottom: '20px',
    left: '50%',
    width: 'clamp(min(600px, calc(100vw - 24px)), calc(100vw - 780px), 1200px)',
    height: '340px',

    transform: isOpen ? 'translate(-50%, 0)' : 'translate(-50%, 120%)',
    opacity: isOpen ? 1 : 0,
    transition: 'transform 0.5s cubic-bezier(0.19, 1, 0.22, 1), opacity 0.3s ease',

    backgroundColor: 'var(--sidebar-main-bg)',
    border: '1px solid var(--sidebar-border-color)',
    borderRadius: '12px',
    boxShadow: '0 20px 60px rgba(0,0,0,0.3), 0 0 0 1px rgba(255,255,255,0.05)',

    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    zIndex: 1101,
    padding: '16px 24px 20px 24px',
  };

  const headerStyle: React.CSSProperties = {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: '10px',
      paddingBottom: '8px',
      borderBottom: '1px solid var(--sidebar-border-color)',
  };

  const contentContainer: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    width: '100%',
    height: '100%',
    gap: '8px',
  };

  const graphSection: React.CSSProperties = {
    flex: 1,
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
  };

  const buttonStyle = (isActive: boolean): React.CSSProperties => ({
    padding: '6px 12px',
    borderRadius: '6px',
    backgroundColor: isActive ? 'var(--input-bg)' : 'transparent',
    border: `1px solid ${isActive ? 'var(--sidebar-border-color)' : 'transparent'}`,
    color: isActive ? 'var(--sidebar-text-primary)' : 'var(--sidebar-text-secondary)',
    fontSize: '0.75rem',
    fontWeight: isActive ? 600 : 500,
    cursor: 'pointer',
    transition: 'all 0.2s',
  });

  const activeTitle = displayMode === 'origin' ? "Köken Dili Dağılımı" : "Geçiş Dili Dağılımı";
  const activeColor = displayMode === 'origin' ? "#3b82f6" : "#10b981";

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={panelStyle} onClick={(e) => e.stopPropagation()}>
        
        <div style={headerStyle}>
            <div />

            <div style={{
                display: 'flex',
                alignItems: 'center',
                fontSize: '0.75rem',
                color: 'var(--sidebar-text-secondary)',
                fontWeight: 500,
                backgroundColor: 'var(--card-bg)',
                padding: '4px 10px',
                borderRadius: '6px',
                border: '1px solid var(--divider)'
            }}>
                {counts ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <div style={{
                            width: '6px',
                            height: '6px',
                            borderRadius: '50%',
                            backgroundColor: '#10b981',
                            boxShadow: '0 0 8px #10b981'
                        }} />
                        {countWords(counts.origin).toLocaleString('tr-TR')} kelime
                    </div>
                ) : (
                    <span>{failed ? 'Bağlantı hatası' : 'Yükleniyor...'}</span>
                )}
            </div>
        </div>

        {!counts ? (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--sidebar-text-secondary)' }}>
            {failed ? 'İstatistikler yüklenemedi. Lütfen biraz sonra tekrar deneyin.' : 'Veriler Analiz Ediliyor...'}
          </div>
        ) : (
          <div style={contentContainer}>
            
            <div style={graphSection}>
              <VerticalBarChart
                title={activeTitle}
                data={activeData}
                color={activeColor}
              />
            </div>

            <div style={{ display: 'flex', gap: '8px', marginTop: 'auto', paddingTop: '6px', borderTop: '1px solid var(--sidebar-border-color)' }}>
              <button 
                style={buttonStyle(displayMode === 'origin')}
                onClick={() => setDisplayMode('origin')}
              >
                Köken Dil
              </button>
              <button 
                style={buttonStyle(displayMode === 'immediate')}
                onClick={() => setDisplayMode('immediate')}
              >
                Geçiş Dili
              </button>
            </div>

          </div>
        )}

      </div>
    </div>
  );
};

export default React.memo(StatsPanel);