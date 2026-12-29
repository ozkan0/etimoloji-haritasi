import { LANGUAGE_REGIONS, LANGUAGE_SPELLINGS, LANGUAGE_VARIANTS } from '../config/languageMapping';
import { Language, LanguageMode, Word, WordFilters, WordOnMap } from '../types/types';
import { getPersistentCoordinates } from '../utils/geoUtils';
import { ALL_LANGUAGES, ALL_PERIODS, UNKNOWN_LANGUAGE } from './constants';

export type LanguageIndex = Map<string, Language>;

const VARIANT_PREFIX = new RegExp(`^(?:${LANGUAGE_VARIANTS.join('|')})[\\s-]+`);

const indexKey = (language: string) => language.toLocaleLowerCase('tr-TR');

export const buildLanguageIndex = (languages: Language[]): LanguageIndex =>
  new Map(languages.map((language) => [indexKey(language.language), language]));

export const getWordLanguage = (word: Word, mode: LanguageMode): string => {
  const language = mode === 'immediate' ? word.immediateSourceLanguage : word.ultimateOriginLanguage || word.originLanguage;
  return (language || UNKNOWN_LANGUAGE).trim();
};

// unlisted names drop their "(...)" and then words like "Eski" one by one, so languages that
// first appear with a new word still get a place: "Orta Yüksek Almanca" ends up at "Almanca"
export const findRegion = (index: LanguageIndex, language: string): Language | undefined => {
  let name = language.replace(/\s*\(.*\)$/, '').trim();
  while (name) {
    const listed = LANGUAGE_SPELLINGS[name] ?? name;
    const region = index.get(indexKey(LANGUAGE_REGIONS[listed] ?? listed));
    if (region) return region;

    const shorter = name.replace(VARIANT_PREFIX, '');
    if (shorter === name) return undefined;
    name = shorter;
  }
  return undefined;
};

// same word, same seed: a word keeps its spot on the map between visits
const placeInRegion = (word: Word, region: Language): WordOnMap => {
  const key = `${word.id}-${word.word}`;
  let seed = 0;
  for (let i = 0; i < key.length; i++) {
    seed = ((seed << 5) - seed + key.charCodeAt(i)) | 0;
  }
  return { ...word, coordinates: getPersistentCoordinates(region, Math.abs(seed)) };
};

export const selectMapWords = (
  words: Word[],
  index: LanguageIndex,
  filters: WordFilters,
  { maxYear, limitPerLang }: { maxYear: number; limitPerLang: number }
): WordOnMap[] => {
  const regions = new Map<string, Language | undefined>();
  const counts = new Map<Language, number>();
  const selected: WordOnMap[] = [];

  for (const word of words) {
    if (filters.period !== ALL_PERIODS && word.period !== filters.period) continue;

    const name = getWordLanguage(word, filters.mode);
    if (filters.language !== ALL_LANGUAGES && name !== filters.language) continue;

    // undated words parse to NaN and stay visible in every year
    if (parseInt(String(word.date), 10) > maxYear) continue;

    if (!regions.has(name)) regions.set(name, findRegion(index, name));
    const region = regions.get(name);
    if (!region) continue;

    // languages that share a region share its limit, otherwise the four kinds of greek pile up on each other
    const count = counts.get(region) ?? 0;
    if (count >= limitPerLang) continue;

    counts.set(region, count + 1);
    selected.push(placeInRegion(word, region));
  }

  return selected;
};

// where the opened word is shown. it falls back to its other language when the current mode has no place for it
export const findWordRegion = (word: Word, index: LanguageIndex, mode: LanguageMode): Language | undefined =>
  findRegion(index, getWordLanguage(word, mode)) ??
  findRegion(index, getWordLanguage(word, mode === 'origin' ? 'immediate' : 'origin'));

export const placeWord = (word: Word, index: LanguageIndex, mode: LanguageMode): WordOnMap | null => {
  const region = findWordRegion(word, index, mode);
  return region ? placeInRegion(word, region) : null;
};
