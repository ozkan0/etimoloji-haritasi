export interface Word {
  id: number | string;
  word: string;
  originLanguage: string; // Legacy fallback
  immediateSourceLanguage?: string;
  ultimateOriginLanguage?: string;
  etymology_text?: string;
  period: string;
  source: string;
  date?: string | number;
  oldestHistory?: {
    dateSortable?: number;
    source?: {
      book?: string | null;
      name?: string | null;
      datePublished?: string | null;
      date?: string | number | null;
      isLinguistic?: boolean;
      isQuote?: boolean;
    };
    date?: string | number | null;
    excerpt?: string | null;
    quote?: string | null;
    language?: {
      name: string;
      description?: string | null;
      description2?: string | null;
    } | null;
  };
  formula?: string;
  originSourceType?: string;
  isControversial?: boolean | string;
  extraInfo?: string;
}

export type LanguageMode = 'origin' | 'immediate';

export interface WordFilters {
  language: string;
  period: string;
  mode: LanguageMode;
}

export interface Language {
  language: string;
  representativeCountry: string;
  center?: [number, number];
  boundingBox: [number, number, number, number];
  polygon?: [number, number][][];
}

export interface WordOnMap extends Word {
  coordinates: [number, number];
}

export interface WordList {
  words: Word[];
  // counts every match, also those that are not loaded
  total: number;
}

export interface MapTarget {
  points: [number, number][];
  // room to keep free around the points, in pixels
  padding: { top: number; right: number; bottom: number; left: number };
}