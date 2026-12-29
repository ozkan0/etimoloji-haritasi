import type { GetStaticProps, NextPage } from 'next';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import path from 'path';
import { promises as fs } from 'fs';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';

// Layouts & UI
import LeftSidebar from '../components/layout/LeftSidebar';
import RightDetailPanel from '../components/layout/RightDetailPanel';
import AboutPanel from '../components/layout/AboutPanel';
import StatsPanel from '../components/layout/StatsPanel';
import ToggleSidebarButton from '../components/ui/ToggleSidebarButton';
import ToggleRightSidebarButton from '../components/ui/ToggleRightSidebarButton';
import SettingsMenu from '../components/ui/SettingsMenu';
import RefreshMarkersButton from '../components/ui/RefreshMarkersButton';
import LoadingScreen from '../components/ui/LoadingScreen';
import ErrorScreen from '../components/ui/ErrorScreen';
import MetaHead from '../components/ui/MetaHead';
import Toast from '../components/ui/Toast';

// Features
import DailyGameButton from '../components/features/game/DailyGameButton';
import NewsTicker from '../components/features/news/NewsTicker';
import RegionLegend from '../components/map/RegionLegend';

// Logic / Types
import { Word, Language, MapTarget, WordFilters } from '../types/types';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { useEtymologyData } from '../hooks/useEtymologyData';
import { wordService } from '../services/wordService';
import { ALL_LANGUAGES, ALL_PERIODS, APP_CONFIG, UI_CONFIG } from '../lib/constants';
import { buildJourney } from '../lib/journey';
import { buildLanguageIndex, placeWord, selectMapWords } from '../lib/mapWords';
import { readStorage, writeStorage } from '../lib/storage';

const MapComponent = dynamic(() => import('../components/map/Map'), {
  ssr: false,
  loading: () => null,
});

const DailyGame = dynamic(() => import('../components/features/game/DailyGame'), { ssr: false });

// its range ends at the current year, which a page built last year would render differently than the browser
const TimeSlider = dynamic(() => import('../components/features/timeline/TimeSlider'), { ssr: false });

const WORD_ERROR = 'Kelime yüklenemedi. Lütfen bağlantınızı kontrol edin.';

interface HomeProps {
  allLanguages: Language[];
}

const Home: NextPage<HomeProps> = ({ allLanguages = [] }) => {
  const router = useRouter();

  // --- DATA FETCHING ---
  const { sidebarWords, mapWords, dailyWord, newsItems, isLoading, isRefreshing, error, refreshMapWords, retry } = useEtymologyData();

  // --- UI STATES ---
  const [isSidebarVisible, setIsSidebarVisible] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const [isRightSidebarVisible, setIsRightSidebarVisible] = useState(false);
  const [isAboutPanelVisible, setIsAboutPanelVisible] = useState(false);
  const [isStatsPanelOpen, setIsStatsPanelOpen] = useState(false);
  const [isGameOpen, setIsGameOpen] = useState(false);
  const [lastOpenedPanel, setLastOpenedPanel] = useState<'left' | 'right' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const clearNotice = useCallback(() => setNotice(null), []);

  // --- SELECTION & FILTER STATES ---
  const [detailPanelWord, setDetailPanelWord] = useState<Word | null>(null);
  const [hasViewedWord, setHasViewedWord] = useState(false);
  const [mapTarget, setMapTarget] = useState<MapTarget | null>(null);
  const [filters, setFilters] = useState<WordFilters>({ language: ALL_LANGUAGES, period: ALL_PERIODS, mode: 'origin' });

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobile(mq.matches);
    update();
    // it would cover the whole map there
    if (mq.matches) setIsSidebarVisible(false);
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const [selectedYear, setSelectedYear] = useState(APP_CONFIG.MAX_YEAR);

  const [limitPerLang, setLimitPerLang] = useState(APP_CONFIG.DEFAULT_LIMIT_PER_LANG);

  useEffect(() => {
    const stored = parseInt(readStorage('limitPerLang') || '', 10);
    if (Number.isFinite(stored)) {
      setLimitPerLang(Math.min(25, Math.max(5, stored)));
    }
  }, []);

  const handleLimitChange = useCallback((value: number) => {
    setLimitPerLang(value);
    writeStorage('limitPerLang', String(value));
  }, []);

  const [showRegions, setShowRegions] = useState(true);

  useEffect(() => {
    if (readStorage('showRegions') === 'false') setShowRegions(false);
  }, []);

  const handleRegionsToggle = useCallback(() => {
    setShowRegions(!showRegions);
    writeStorage('showRegions', String(!showRegions));
  }, [showRegions]);

  // --- WORDS ON THE MAP ---
  const languageIndex = useMemo(() => buildLanguageIndex(allLanguages), [allLanguages]);

  const filteredWordsOnMap = useMemo(
    () => selectMapWords(mapWords, languageIndex, filters, { maxYear: selectedYear, limitPerLang }),
    [mapWords, languageIndex, filters, selectedYear, limitPerLang]
  );

  // the opened word stays on the map even when the filters or the timeline would hide it
  const wordsOnMap = useMemo(() => {
    if (!detailPanelWord || filteredWordsOnMap.some(w => w.id === detailPanelWord.id)) return filteredWordsOnMap;
    const openedWord = placeWord(detailPanelWord, languageIndex, filters.mode);
    return openedWord ? [...filteredWordsOnMap, openedWord] : filteredWordsOnMap;
  }, [filteredWordsOnMap, detailPanelWord, languageIndex, filters.mode]);

  const journey = useMemo(
    () => detailPanelWord && detailPanelWord.etymology_text !== undefined
      ? buildJourney(detailPanelWord, languageIndex, filters.mode)
      : null,
    [detailPanelWord, languageIndex, filters.mode]
  );

  // --- HANDLERS ---

  // word from a shared link that is still loading; anything the visitor opens or closes meanwhile wins
  const pendingLinkRef = useRef<string | null>(null);
  const openedIdRef = useRef<Word['id'] | null>(null);

  // resolves to the complete word, or to null when the visitor has moved on in the meantime
  const openWord = useCallback(async (word: Word): Promise<Word | null> => {
    pendingLinkRef.current = null;
    openedIdRef.current = word.id;
    setDetailPanelWord(word);
    setHasViewedWord(true);
    setIsRightSidebarVisible(true);
    setLastOpenedPanel('right');
    if (word.etymology_text !== undefined) return word;

    // when the text cannot be loaded, the word is shown without it
    const details = (await wordService.fetchWordById(word.id)) ?? { etymology_text: '' };
    if (openedIdRef.current !== word.id) return null;
    const fullWord = { ...word, ...details };
    setDetailPanelWord(fullWord);
    return fullWord;
  }, []);

  // the whole journey when the word has one, otherwise just the word
  const showOnMap = useCallback((word: Word) => {
    const stops = buildJourney(word, languageIndex, filters.mode)?.stops ?? [placeWord(word, languageIndex, filters.mode)];
    const points = stops.flatMap((stop) => (stop ? [stop.coordinates] : []));
    if (points.length === 0) return;
    setMapTarget({
      points,
      padding: {
        top: 110,
        bottom: 150,
        left: isMobile ? 50 : 80 + (isSidebarVisible ? UI_CONFIG.SIDEBAR_WIDTH : 0),
        right: isMobile ? 50 : 80 + UI_CONFIG.DETAIL_PANEL_WIDTH,
      },
    });
  }, [languageIndex, filters.mode, isMobile, isSidebarVisible]);

  const handleWordSelect = useCallback(async (word: Word) => {
    const openedWord = await openWord(word);
    if (openedWord) showOnMap(openedWord);
  }, [openWord, showOnMap]);

  const handleGameWord = useCallback(async (id: Word['id']) => {
    setIsGameOpen(false);
    const word = await wordService.fetchWordById(id);
    if (!word) return setNotice(WORD_ERROR);
    handleWordSelect(word);
    // on phones the panel would cover the map
    if (isMobile) setIsRightSidebarVisible(false);
  }, [handleWordSelect, isMobile]);

  const handleShowJourney = useCallback(() => {
    if (!detailPanelWord) return;
    if (isMobile) {
      setIsRightSidebarVisible(false);
      setIsSidebarVisible(false);
    }
    showOnMap(detailPanelWord);
  }, [detailPanelWord, isMobile, showOnMap]);

  const handleFilterToggle = useCallback((type: 'language' | 'period', value: string) => {
    setFilters(prev => {
      if (type === 'period') return { ...prev, period: prev.period === value ? ALL_PERIODS : value };
      const isActive = prev.mode === 'origin' && prev.language === value;
      return { ...prev, mode: 'origin', language: isActive ? ALL_LANGUAGES : value };
    });
    if (!window.matchMedia('(max-width: 767px)').matches) {
      setIsSidebarVisible(true);
      setLastOpenedPanel('left');
    }
  }, []);

  const closeWord = useCallback(() => {
    pendingLinkRef.current = null;
    openedIdRef.current = null;
    setDetailPanelWord(null);
    setIsRightSidebarVisible(false);
    setMapTarget(null);
    if (router.query.word) {
      router.replace('/', undefined, { shallow: true });
    }
  }, [router]);
  useEscapeKey(detailPanelWord !== null, closeWord);

  const toggleSidebar = () => {
    const next = !isSidebarVisible;
    setIsSidebarVisible(next);
    if (next) setLastOpenedPanel('left');
  };
  const toggleRightSidebar = () => {
    if (!detailPanelWord) return;
    const next = !isRightSidebarVisible;
    setIsRightSidebarVisible(next);
    if (next) setLastOpenedPanel('right');
  };
  const toggleAboutPanel = () => setIsAboutPanelVisible(prev => !prev);
  const closeStatsPanel = useCallback(() => setIsStatsPanelOpen(false), []);
  const closeGame = useCallback(() => {
    setIsGameOpen(false);
    // a shared link opens the game, a reload afterwards should not
    if (router.query.oyun !== undefined) router.replace('/', undefined, { shallow: true });
  }, [router]);

  const handleBackdropClick = () => {
    if (isSidebarVisible && isRightSidebarVisible) {
      if (lastOpenedPanel === 'left') setIsSidebarVisible(false);
      else setIsRightSidebarVisible(false);
    } else if (isRightSidebarVisible) {
      setIsRightSidebarVisible(false);
    } else if (isSidebarVisible) {
      setIsSidebarVisible(false);
    }
  };

  const leftSidebarZ = lastOpenedPanel === 'left' ? 1003 : 1002;
  const rightPanelZ = lastOpenedPanel === 'left' ? 1002 : 1003;

  // --- URL SYNC ---
  useEffect(() => {
    if (!router.isReady || !detailPanelWord || router.query.word === detailPanelWord.word) return;
    router.replace({ pathname: '/', query: { word: detailPanelWord.word } }, undefined, { shallow: true });
  }, [detailPanelWord, router]);

  // a shared link is opened once. after that the url only follows what the visitor does
  const isLinkHandledRef = useRef(false);
  useEffect(() => {
    if (!router.isReady || isLinkHandledRef.current) return;
    isLinkHandledRef.current = true;

    // the link that comes with a shared result
    if (router.query.oyun !== undefined) setIsGameOpen(true);

    const linkedWord = router.query.word;
    if (typeof linkedWord !== 'string' || !linkedWord) return;

    pendingLinkRef.current = linkedWord;
    wordService.fetchWordByExact(linkedWord)
      .then((found) => {
        if (pendingLinkRef.current !== linkedWord) return;
        if (found) handleWordSelect(found);
        else setNotice(`“${linkedWord}” sözlüğümüzde bulunamadı.`);
      })
      .catch((err) => {
        console.error('Linked word error:', err);
        setNotice(WORD_ERROR);
      });
  }, [router, handleWordSelect]);

  return (
    <div style={{ height: '100vh', width: '100vw', position: 'relative', overflow: 'hidden' }}>

      <MetaHead selectedWord={detailPanelWord} />

      <LoadingScreen isLoading={isLoading} />
      {error && !isLoading && <ErrorScreen onRetry={retry} />}
      <SettingsMenu
        onAboutClick={toggleAboutPanel} 
        onStatsClick={() => setIsStatsPanelOpen(true)} 
        limitPerLang={limitPerLang}
        onLimitChange={handleLimitChange}
        showRegions={showRegions}
        onRegionsToggle={handleRegionsToggle}
      />
      <RefreshMarkersButton onClick={refreshMapWords} isRefreshing={isRefreshing} armed={hasViewedWord} panelOpen={(detailPanelWord !== null && isRightSidebarVisible) || (isMobile && isSidebarVisible)} isMobile={isMobile} />

      <DailyGameButton isGameOpen={isGameOpen} onClick={() => setIsGameOpen(true)} />
      {isGameOpen && <DailyGame onClose={closeGame} onShowWord={handleGameWord} />}

      <AboutPanel isVisible={isAboutPanelVisible} onClose={() => setIsAboutPanelVisible(false)} />

      {(isSidebarVisible || (detailPanelWord && isRightSidebarVisible)) && (
        <div className="mobile-backdrop" onClick={handleBackdropClick} aria-hidden="true" />
      )}

      <ToggleSidebarButton isVisible={isSidebarVisible} onClick={toggleSidebar} zIndex={leftSidebarZ} />
      {detailPanelWord && (
        <ToggleRightSidebarButton isVisible={isRightSidebarVisible} onClick={toggleRightSidebar} zIndex={rightPanelZ} />
      )}

      <LeftSidebar
        allWords={sidebarWords}
        dailyWord={dailyWord}
        onWordSelect={handleWordSelect}
        onHomeClick={closeWord}
        isVisible={isSidebarVisible}
        filters={filters}
        onFiltersChange={setFilters}
        zIndex={leftSidebarZ}
      />

      <main style={{ height: '100%', width: '100%', position: 'absolute', top: 0, left: 0 }}>
        <MapComponent
          wordsOnMap={wordsOnMap}
          journeyStops={journey?.stops ?? null}
          journeyYear={detailPanelWord?.date}
          target={mapTarget}
          showRegions={showRegions}
          filters={filters}
          maxYear={selectedYear}
          languageIndex={languageIndex}
          onMarkerClick={openWord}
          selectedWordKey={detailPanelWord ? `${detailPanelWord.id}-${detailPanelWord.word}` : null}
        />
      </main>

      {showRegions && <RegionLegend isLeftOpen={isSidebarVisible} />}

      <TimeSlider
        year={selectedYear}
        onChange={setSelectedYear}
        isLeftOpen={isSidebarVisible}
        isRightOpen={detailPanelWord !== null && isRightSidebarVisible}
        disabled={false}
      />

      <NewsTicker newsItems={newsItems} />

      <RightDetailPanel
        word={detailPanelWord}
        languageIndex={languageIndex}
        journeyLanguages={journey?.languages ?? null}
        onShowJourney={handleShowJourney}
        onClose={closeWord}
        isOpen={isRightSidebarVisible}
        onFilterToggle={handleFilterToggle}
        filters={filters}
        zIndex={rightPanelZ}
      />
      <StatsPanel
        isOpen={isStatsPanelOpen}
        onClose={closeStatsPanel}
      />
      <Toast message={isLoading ? null : notice} onDone={clearNotice} />
    </div>
  );
};

export default Home;

export const getStaticProps: GetStaticProps = async () => {
  const dataDirectory = path.join(process.cwd(), 'data');
  const languagesFilePath = path.join(dataDirectory, 'languages.json');
  const languagesJsonData = await fs.readFile(languagesFilePath, 'utf8');
  const allLanguages: Language[] = JSON.parse(languagesJsonData);

  return {
    props: {
      allLanguages,
    },
  };
};