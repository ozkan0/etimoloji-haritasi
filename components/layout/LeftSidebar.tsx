import React, { useState, useMemo, useEffect, useRef } from 'react';
import { LanguageMode, Word, WordFilters, WordList } from '../../types/types';
import { trackEvent } from '../../lib/analytics';
import { ALL_LANGUAGES, ALL_PERIODS, PERIOD_COLORS, PERIOD_NAMES } from '../../lib/constants';
import { wordService } from '../../services/wordService';
import { useEscapeKey } from '../../hooks/useEscapeKey';

interface LeftSidebarProps {
  allWords: Word[];
  dailyWord?: Word | null;
  onWordSelect: (word: Word) => void;
  onHomeClick: () => void;
  isVisible: boolean;
  filters: WordFilters;
  onFiltersChange: (filters: WordFilters) => void;
  zIndex?: number;
}

const RESULTS_PER_PAGE = 20;

type ListKind = 'search' | 'filter';

interface FetchedList extends WordList {
  kind: ListKind;
  // long lists arrive in parts
  loadMore?: (offset: number) => Promise<WordList>;
}

const onKeyActivate = (handler: () => void) => (e: React.KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    handler();
  }
};

// --- CUSTOM DROPDOWN ---
interface DropdownProps {
  options: string[];
  value: string;
  onChange: (val: string) => void;
}

const CustomDropdown: React.FC<DropdownProps> = ({ options, value, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEscapeKey(isOpen, () => setIsOpen(false));

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%' }}>
      <div
        onClick={() => setIsOpen(!isOpen)}
        role="button"
        tabIndex={0}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIsOpen(!isOpen); }
        }}
        style={{
          width: '100%', padding: '12px 16px', borderRadius: '10px',
          border: isOpen ? '1px solid var(--detailspanel-header-bg)' : '1px solid var(--sidebar-border-color)',
          backgroundColor: 'rgba(0,0,0,0.2)', color: '#FFF3E0',
          fontSize: '0.9rem', fontWeight: 500, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          transition: 'all 0.2s ease', boxShadow: isOpen ? '0 0 0 2px rgba(14, 165, 233, 0.2)' : 'none'
        }}
      >
        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</span>
        <span style={{ fontSize: '0.7rem', opacity: 0.7, transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s' }}>▼</span>
      </div>
      {isOpen && (
        <div style={{
          position: 'absolute', top: '110%', left: 0, width: '100%', maxHeight: '250px', overflowY: 'auto',
          backgroundColor: 'var(--sidebar-main-bg)', border: '1px solid var(--sidebar-border-color)',
          borderRadius: '10px', boxShadow: '0 10px 25px rgba(0,0,0,0.3)', zIndex: 1005, padding: '5px'
        }} className="custom-dropdown-menu" role="listbox">
          {options.map((opt) => (
            <div
              key={opt}
              onClick={() => { onChange(opt); setIsOpen(false); }}
              role="option"
              aria-selected={opt === value}
              tabIndex={0}
              onKeyDown={onKeyActivate(() => { onChange(opt); setIsOpen(false); })}
              className="dropdown-item"
              style={{
                padding: '10px 12px', borderRadius: '6px', fontSize: '0.85rem', cursor: 'pointer',
                color: opt === value ? 'white' : 'var(--sidebar-text-primary)',
                backgroundColor: opt === value ? 'var(--detailspanel-header-bg)' : 'transparent',
              }}
            >
              {opt}
            </div>
          ))}
        </div>
      )}
      <style jsx global>{`
        .custom-dropdown-menu::-webkit-scrollbar { width: 6px; }
        .custom-dropdown-menu::-webkit-scrollbar-thumb { background: rgba(150,150,150,0.3); border-radius: 3px; }
        .dropdown-item:hover { background-color: var(--sidebar-item-hover-bg); }
        .dropdown-item[style*="background-color: var(--detailspanel-header-bg)"]:hover {
           background-color: var(--detailspanel-header-bg) !important; opacity: 0.9;
        }
      `}</style>
    </div>
  );
};

const LeftSidebar: React.FC<LeftSidebarProps> = ({ allWords, dailyWord, onWordSelect, onHomeClick, isVisible, filters, onFiltersChange, zIndex = 1002 }) => {

  // --- STATE ---
  const [searchTerm, setSearchTerm] = useState('');

  // null while the list shows allWords, the short sample that comes with the map
  const [fetchedList, setFetchedList] = useState<FetchedList | null>(null);
  const [loadingKind, setLoadingKind] = useState<ListKind | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasListError, setHasListError] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const lastRequestRef = useRef(0);

  const isSearching = loadingKind === 'search';
  const isFetchingList = loadingKind === 'filter';

  // --- LIST LOADING ---
  const loadList = async (kind: ListKind, request: Promise<WordList>, loadMore?: FetchedList['loadMore']) => {
    const requestId = ++lastRequestRef.current;
    const isLatest = () => requestId === lastRequestRef.current;

    setLoadingKind(kind);
    setIsLoadingMore(false);
    setHasListError(false);
    try {
      const list = await request;
      if (!isLatest()) return;
      setFetchedList({ kind, loadMore, ...list });
      setCurrentPage(1);
    } catch (err) {
      console.error('Word list error:', err);
      if (isLatest()) setHasListError(true);
    } finally {
      if (isLatest()) setLoadingKind(null);
    }
  };

  const showDefaultList = () => {
    lastRequestRef.current++;
    setFetchedList(null);
    setLoadingKind(null);
    setIsLoadingMore(false);
    setHasListError(false);
    setCurrentPage(1);
  };

  // --- PAGINATION LOGIC ---
  const listedWords = fetchedList ? fetchedList.words : allWords;
  const reachableCount = fetchedList?.loadMore ? fetchedList.total : listedWords.length;
  const totalPages = Math.ceil(reachableCount / RESULTS_PER_PAGE) || 1;
  const paginatedWords = listedWords.slice((currentPage - 1) * RESULTS_PER_PAGE, currentPage * RESULTS_PER_PAGE);

  const goToNextPage = async () => {
    const nextPage = Math.min(totalPages, currentPage + 1);
    const loadedCount = listedWords.length;

    if (fetchedList?.loadMore && loadedCount < Math.min(nextPage * RESULTS_PER_PAGE, fetchedList.total)) {
      const requestId = lastRequestRef.current;
      setIsLoadingMore(true);
      try {
        const { words } = await fetchedList.loadMore(loadedCount);
        if (requestId !== lastRequestRef.current) return;
        setFetchedList({ ...fetchedList, words: [...fetchedList.words, ...words] });
      } catch (err) {
        console.error('Word list error:', err);
        if (requestId === lastRequestRef.current) setHasListError(true);
        return;
      } finally {
        if (requestId === lastRequestRef.current) setIsLoadingMore(false);
      }
    }
    setCurrentPage(nextPage);
  };

  // --- LANGUAGES ---
  const [completeLangs, setCompleteLangs] = useState<{ origins: string[], immediates: string[] } | null>(null);

  useEffect(() => {
    fetch('/api/languages')
      .then(res => res.json())
      .then(data => {
        if (data.error) {
          console.error(`Language fetch error: ${data.error}`);
          return;
        }
        if (data.origins && data.immediates) {
           setCompleteLangs(data);
        }
      })
      .catch(err => console.error(`Language API connection error: ${err.message}`));
  }, []);

  const availableLanguages = useMemo(() => {
    if (completeLangs) {
       return [ALL_LANGUAGES, ...(filters.mode === 'immediate' ? completeLangs.immediates : completeLangs.origins)];
    }

    const coreLanguages = [
      'Türkçe', 'Arapça', 'Fransızca', 'Farsça', 'İtalyanca',
      'Almanca', 'İspanyolca', 'İngilizce', 'Latince', 'Yunanca'
    ];
    let dynamicLangs: string[];
    
    if (filters.mode === 'immediate') {
      dynamicLangs = allWords
        .map(w => w.immediateSourceLanguage || 'Bilinmiyor')
        .filter(lang => lang && lang !== 'Bilinmiyor') as string[];
    } else {
      dynamicLangs = allWords.map(w => w.ultimateOriginLanguage || w.originLanguage);
    }
    
    const uniqueLangs = [...new Set([...coreLanguages, ...dynamicLangs])];
    uniqueLangs.sort((a, b) => a.localeCompare(b, 'tr'));
    return [ALL_LANGUAGES, ...uniqueLangs];
  }, [allWords, filters.mode, completeLangs]);

  // --- HANDLERS ---
  const leaveSearch = () => {
    if (isSearching || fetchedList?.kind === 'search') showDefaultList();
  };

  const handleExecuteSearch = () => {
    if (!searchTerm.trim()) {
      leaveSearch();
      return;
    }
    trackEvent('search', { query: searchTerm });
    loadList('search', wordService.searchWords(searchTerm));
  };
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') handleExecuteSearch();
  };
  const handleClearSearch = () => {
    setSearchTerm('');
    leaveSearch();
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    onFiltersChange({ ...filters, language: ALL_LANGUAGES, period: ALL_PERIODS });
    showDefaultList();
  };

  const handleFetchList = () => {
    if (searchTerm.trim()) {
      handleExecuteSearch();
      return;
    }
    const { language, period, mode } = filters;
    const loadPage = (offset: number) => wordService.fetchFilteredWords(language, period, mode, offset);
    loadList('filter', loadPage(0), loadPage);
  };

  const handleModeChange = (mode: LanguageMode) => onFiltersChange({ ...filters, mode, language: ALL_LANGUAGES });
  const handlePeriodToggle = (period: string) => onFiltersChange({ ...filters, period: filters.period === period ? ALL_PERIODS : period });

  // --- STYLES ---
  const dynamicSidebarStyle: React.CSSProperties = { position: 'absolute', height: '100vh', zIndex: zIndex, transition: 'transform 0.3s ease-in-out', boxShadow: '8px 0 28px rgba(0, 0, 0, 0.28)', width: 'var(--left-sidebar-w)', backgroundColor: 'var(--sidebar-main-bg)', border: '1px solid var(--sidebar-border-color)', color: 'var(--sidebar-text-primary)', display: 'flex', flexDirection: 'column', fontFamily: 'inherit', borderRadius: '0 22px 22px 0', overflow: 'hidden', transform: isVisible ? 'translateX(0)' : 'translateX(-100%)', };
  const headerStyle: React.CSSProperties = { padding: '20px 20px 15px 20px', backgroundColor: 'var(--sidebar-header-bg)', color: 'white' };

  const searchContainerStyle: React.CSSProperties = { position: 'relative', display: 'flex', alignItems: 'center', width: '100%', marginBottom: '15px', marginTop: '14px', backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: '8px', border: '1px solid rgba(255, 243, 224, 0.1)', padding: '4px 10px' };
  const searchInputStyle: React.CSSProperties = { flex: 1, border: 'none', background: 'transparent', padding: '10px 5px', color: '#FFF3E0', fontSize: '0.95rem', outline: 'none', fontFamily: 'inherit' };
  const clearButtonStyle: React.CSSProperties = { background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: 'rgba(255, 255, 255, 0.7)', padding: '0 5px' };

  const wordListStyle: React.CSSProperties = { listStyle: 'none', margin: 0, padding: '10px', overflowY: 'auto', flex: 1, paddingBottom: '90px', backgroundColor: 'var(--sidebar-main-bg)' };
  const wordItemStyle: React.CSSProperties = { padding: '12px 10px', cursor: 'pointer', display: 'flex', flexDirection: 'column', transition: 'all 0.2s ease', borderRadius: '10px', marginBottom: '4px', borderLeft: '4px solid transparent' };
  const wordDetailStyle: React.CSSProperties = { color: '#6A8688', marginTop: '4px', fontSize: '0.8rem', opacity: 0.95 };
  const footerStyle: React.CSSProperties = { position: 'absolute', bottom: 0, left: 0, width: '100%', backgroundColor: 'var(--sidebar-header-bg)', color: 'white', padding: '15px 20px', borderTop: '1px solid rgba(255,255,255,0.1)', zIndex: 10, boxShadow: '0 -4px 15px rgba(0,0,0,0.15)', cursor: 'pointer', borderBottomLeftRadius: '22px', borderBottomRightRadius: '22px' };
  const resetButtonStyle: React.CSSProperties = { padding: '8px 16px', backgroundColor: 'rgba(255, 99, 71, 0.15)', border: '1px solid rgba(255, 99, 71, 0.4)', color: '#ffcccc', borderRadius: '8px', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, transition: 'all 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', whiteSpace: 'nowrap', fontFamily: 'inherit' };
  const paginationButtonStyle: React.CSSProperties = { padding: '6px 12px', backgroundColor: 'var(--sidebar-item-hover-bg)', border: '1px solid var(--sidebar-border-color)', color: 'var(--sidebar-text-primary)', borderRadius: '6px', fontSize: '0.8rem', transition: 'all 0.2s', fontFamily: 'inherit' };
  const sliderLabelStyle: React.CSSProperties = { fontSize: '0.75rem', color: 'rgba(255,255,255,0.8)', marginBottom: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' };
  const rangeInputStyle: React.CSSProperties = { width: '100%', cursor: 'pointer', accentColor: 'var(--detailspanel-header-bg)' };

  const segmentContainerStyle: React.CSSProperties = { display: 'flex', width: '100%', backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: '8px', padding: '4px', gap: '4px', marginTop: '4px', boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.3)' };
  const getSegmentStyle = (periodName: string, isActive: boolean): React.CSSProperties => {
    let backgroundColor = 'transparent';
    let borderColor = 'transparent';
    let boxShadow = 'none';

    if (isActive) {
      if (periodName === 'Köken Dil' || periodName === 'Geçiş Dili') {
        backgroundColor = 'rgba(45, 212, 191, 0.15)';
        borderColor = 'rgba(45, 212, 191, 0.4)';
        boxShadow = '0 0 8px rgba(45, 212, 191, 0.15)';
      } else {
        switch (periodName) {
          case PERIOD_NAMES.OSMANLI_ONCESI:
            backgroundColor = PERIOD_COLORS.OSMANLI_ONCESI.bg;
            borderColor = PERIOD_COLORS.OSMANLI_ONCESI.border;
            break;
          case PERIOD_NAMES.OSMANLI:
            backgroundColor = PERIOD_COLORS.OSMANLI.bg;
            borderColor = PERIOD_COLORS.OSMANLI.border;
            break;
          case PERIOD_NAMES.CUMHURIYET:
            backgroundColor = PERIOD_COLORS.CUMHURIYET.bg;
            borderColor = PERIOD_COLORS.CUMHURIYET.border;
            break;
          default:
            backgroundColor = PERIOD_COLORS.DEFAULT;
        }
      }
    }
    return {
      flex: 1, padding: '8px 2px', fontSize: '0.75rem', textAlign: 'center', cursor: 'pointer', borderRadius: '6px',
      backgroundColor: backgroundColor, border: isActive ? `1px solid ${borderColor}` : '1px solid transparent',
      color: isActive ? ((periodName === 'Köken Dil' || periodName === 'Geçiş Dili') ? '#2DD4BF' : 'white') : 'rgba(255,255,255,0.7)', fontWeight: isActive ? 700 : 500, transition: 'all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1)',
      userSelect: 'none', whiteSpace: 'normal', lineHeight: '1.2', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '40px', boxShadow: boxShadow || (isActive ? '0 2px 4px rgba(0,0,0,0.2)' : 'none')
    };
  };

  return (
    <div style={dynamicSidebarStyle} className="sidebar-main">
      <div style={headerStyle} className="sidebar-header">
        <style jsx>{` .modern-input::placeholder { color: #FFF3E0; opacity: 0.55; } `}</style>

        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', marginBottom: '5px' }}>
          <button
            onClick={onHomeClick}
            style={{
              margin: 0,
              padding: 0,
              fontSize: '1.4rem',
              fontWeight: 800,
              border: 'none',
              background: 'transparent',
              color: 'inherit',
              cursor: 'pointer',
              fontFamily: 'inherit'
            }}
            title="Ana sayfaya dön"
          >
            Etimoloji Haritası
          </button>
        </div>

        <div style={searchContainerStyle}>
          <button onClick={handleExecuteSearch} aria-label="Ara" style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', display: 'flex', alignItems: 'center' }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.7, cursor: 'pointer' }}><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
          </button>
          <input
            className="modern-input"
            type="text"
            placeholder="Kelime Ara..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={handleKeyDown}
            style={searchInputStyle}
          />
          {searchTerm && <button onClick={handleClearSearch} aria-label="Aramayı temizle" style={clearButtonStyle}>×</button>}
        </div>

        {/* Embedded Filters Content */}
        <div style={{ 
          display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px',
          backgroundColor: 'rgba(0, 0, 0, 0.2)', padding: '14px',
          borderRadius: '10px',
          border: '1px solid var(--sidebar-border-color)',
          boxShadow: 'inset 0 4px 10px rgba(255,255,255,0.06)'
        }}>
            <CustomDropdown options={availableLanguages} value={filters.language} onChange={(language) => onFiltersChange({ ...filters, language })} />

            <div style={{ display: 'flex', width: '100%', backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: '8px', padding: '4px', gap: '4px', boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.3)' }}>
              <div
                style={getSegmentStyle('Köken Dil', filters.mode === 'origin')}
                onClick={() => handleModeChange('origin')}
                role="button"
                tabIndex={0}
                aria-pressed={filters.mode === 'origin'}
                onKeyDown={onKeyActivate(() => handleModeChange('origin'))}
              >
                Köken Dil
              </div>
              <div
                style={getSegmentStyle('Geçiş Dili', filters.mode === 'immediate')}
                onClick={() => handleModeChange('immediate')}
                role="button"
                tabIndex={0}
                aria-pressed={filters.mode === 'immediate'}
                onKeyDown={onKeyActivate(() => handleModeChange('immediate'))}
              >
                Geçiş Dili
              </div>
            </div>

            <div style={segmentContainerStyle}>
              {(['O. Öncesi', 'Osmanlı', 'Cumhuriyet'] as const).map(period => (
                <div
                  key={period}
                  style={getSegmentStyle(period, filters.period === period)}
                  onClick={() => handlePeriodToggle(period)}
                  role="button"
                  tabIndex={0}
                  aria-pressed={filters.period === period}
                  onKeyDown={onKeyActivate(() => handlePeriodToggle(period))}
                >
                  {period}
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '2px', gap: '8px' }}>
              <button
                className="filter-action-btn"
                onClick={handleFetchList}
                disabled={isFetchingList}
                title="Seçili filtreleri listeye getir"
                style={{
                  flex: 1,
                  padding: '8px 16px', 
                  backgroundColor: 'var(--listeye-getir-btn)',
                  border: '1px solid rgba(47, 134, 168, 0.5)',
                  color: 'white', 
                  borderRadius: '8px', 
                  cursor: isFetchingList ? 'wait' : 'pointer', 
                  fontSize: '0.85rem', 
                  fontWeight: 600, 
                  transition: 'all 0.2s', 
                  fontFamily: 'inherit',
                  opacity: isFetchingList ? 0.7 : 1
                }}>
                {isFetchingList ? 'Yükleniyor...' : 'Listeye Getir'}
              </button>
              <button className="filter-action-btn" style={resetButtonStyle} onClick={handleResetFilters} title="Filtreleri sıfırla">Sıfırla</button>
            </div>
        </div>

      </div>

      <ul style={wordListStyle}>
        {!isSearching && !hasListError && (
          <div style={{ padding: '0 10px 10px 10px', fontSize: '0.8rem', color: '#6A8688', display: 'flex', justifyContent: 'space-between' }}>
            <span>{fetchedList ? `${fetchedList.total.toLocaleString('tr-TR')} kelime bulundu` : `Rastgele ${allWords.length} kelime`}</span>
            {listedWords.length > 0 && <span>Sayfa {currentPage} / {totalPages}</span>}
          </div>
        )}
        
        {isSearching && (
          <div style={{ padding: '20px', textAlign: 'center', color: '#6A8688', opacity: 0.8, fontStyle: 'italic' }}>Aranıyor...</div>
        )}
        
        {!isSearching && hasListError && (
          <div role="alert" style={{ padding: '20px', textAlign: 'center', color: '#6A8688' }}>Kelimeler getirilemedi. Bağlantınızı kontrol edip tekrar deneyin.</div>
        )}

        {!isSearching && !hasListError && paginatedWords.map(word => (
          <li key={`${word.id}-${word.word}`} onClick={() => onWordSelect(word)} role="button" tabIndex={0} onKeyDown={onKeyActivate(() => onWordSelect(word))} style={wordItemStyle} onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'var(--sidebar-item-hover-bg)'; e.currentTarget.style.borderLeft = '4px solid var(--sidebar-header-bg)'; }} onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.borderLeft = '4px solid transparent'; }}>
            <div style={{ fontWeight: 700, fontSize: '1rem' }}>{word.word}</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2px' }}>
              <small style={wordDetailStyle}>{word.ultimateOriginLanguage || word.originLanguage}</small>
              <small style={wordDetailStyle}>{word.period}</small>
            </div>
          </li>
        ))}
        
        {!isSearching && !hasListError && listedWords.length === 0 && (
          <div style={{ padding: '20px', textAlign: 'center', color: '#6A8688', opacity: 0.8 }}>Sonuç bulunamadı.</div>
        )}

        {/* Pagination Controls */}
        {!isSearching && !hasListError && totalPages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', marginTop: '15px', paddingBottom: '15px' }}>
            <button 
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={currentPage === 1}
              style={{ ...paginationButtonStyle, opacity: currentPage === 1 ? 0.5 : 1, cursor: currentPage === 1 ? 'default' : 'pointer' }}
            >
              Önceki
            </button>
            <span style={{ display: 'flex', alignItems: 'center', fontSize: '0.85rem', color: 'var(--sidebar-text-primary)' }}>{currentPage}</span>
            <button 
              onClick={goToNextPage}
              disabled={currentPage === totalPages || isLoadingMore}
              style={{ ...paginationButtonStyle, opacity: currentPage === totalPages || isLoadingMore ? 0.5 : 1, cursor: currentPage === totalPages ? 'default' : isLoadingMore ? 'wait' : 'pointer' }}
            >
              Sonraki
            </button>
          </div>
        )}
      </ul>

      {dailyWord && (
        <div className="word-of-the-day-card" onClick={() => onWordSelect(dailyWord)} style={{ backgroundColor: 'var(--sidebar-main-bg)', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
          <div className="word-of-the-day-badge" style={{ color: 'var(--word-of-the-day-label)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--word-of-the-day-label)' }}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
            GÜNÜN KELİMESİ
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative', zIndex: 2 }}>
            <div className="word-of-the-day-title" style={{ fontSize: '1.4rem', letterSpacing: '0.5px', color: 'var(--etymology-text)' }}>{dailyWord.word}</div>
            <div className="word-of-the-day-lang" style={{ border: '1px solid var(--badge-border)', background: 'var(--badge-bg)', color: 'var(--badge-text)' }}>{dailyWord.ultimateOriginLanguage || dailyWord.originLanguage}</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default React.memo(LeftSidebar);