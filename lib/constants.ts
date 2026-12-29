export const APP_CONFIG = {
  MIN_YEAR: 1000,
  MAX_YEAR: new Date().getFullYear(),
  DEFAULT_LIMIT_PER_LANG: 5,
};

// for link previews, unless NEXT_PUBLIC_SITE_URL is set
export const SITE_URL = 'https://etimoloji-haritasi.vercel.app';

export const ALL_LANGUAGES = 'Tüm Diller';
export const ALL_PERIODS = 'Tüm Dönemler';
export const UNKNOWN_LANGUAGE = 'Bilinmiyor';

// gemini-2.5-flash was shut down on 2026-12-01, google names this one as its replacement
export const GEMINI_MODEL = 'gemini-3.5-flash-lite';

export const MAP_CONFIG = {
  DEFAULT_CENTER: [39.9334, 32.8597] as [number, number],
  DEFAULT_ZOOM: 5,
  MIN_ZOOM: 3,
  // lets phones see a journey from japan or peru in one piece
  JOURNEY_MIN_ZOOM: 2,
  MAX_ZOOM: 7,
  BOUNDS: [
    [-40, -80], 
    [75, 170], 
  ] as [[number, number], [number, number]],
  TILES: {
    LIGHT: (token: string) => `https://{s}.tile.jawg.io/jawg-light/{z}/{x}/{y}{r}.png?access-token=${token}`,
    DARK: (token: string) => `https://{s}.tile.jawg.io/cff409a6-f8fe-4c7b-a746-46097db4ee20/{z}/{x}/{y}{r}.png?access-token=${token}`,
    // careful: carto basemaps now need an api key, so no-token fallback is plain osm
    FALLBACK: "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
  }
};

export const PERIOD_COLORS = {
  OSMANLI_ONCESI: { bg: '#D97706', border: '#B45309' },
  OSMANLI: { bg: '#166534', border: '#14532D' },
  CUMHURIYET: { bg: '#B91C1C', border: '#991B1B' },
  DEFAULT: 'var(--detailspanel-header-bg)'
};

export const PERIOD_NAMES = {
  OSMANLI_ONCESI: 'O. Öncesi',
  OSMANLI_ONCESI_FULL: 'Osmanlı Öncesi',
  OSMANLI: 'Osmanlı',
  CUMHURIYET: 'Cumhuriyet'
};

export const PERIOD_ALIASES: Record<string, string> = {
  [PERIOD_NAMES.OSMANLI_ONCESI_FULL]: PERIOD_NAMES.OSMANLI_ONCESI,
  [PERIOD_NAMES.OSMANLI_ONCESI]: PERIOD_NAMES.OSMANLI_ONCESI,
  [PERIOD_NAMES.OSMANLI]: PERIOD_NAMES.OSMANLI,
  [PERIOD_NAMES.CUMHURIYET]: PERIOD_NAMES.CUMHURIYET,
};

export const UI_CONFIG = {
  SIDEBAR_WIDTH: 350,
  DETAIL_PANEL_WIDTH: 390,
  MOBILE_BREAKPOINT: 768,
};

export const normalizePeriodLabel = (value: string): string => {
  const raw = String(value || '').trim();
  return PERIOD_ALIASES[raw] || raw;
};