import { LANGUAGE_REGIONS, LANGUAGE_SPELLINGS, LANGUAGE_VARIANTS } from '../config/languageMapping';
import { Language, LanguageMode, Word } from '../types/types';
import { UNKNOWN_LANGUAGE } from './constants';
import { findRegion, findWordRegion, getWordLanguage, LanguageIndex, placeWord } from './mapWords';

export interface JourneyStop {
  // oldest first. languages that share a place, such as "Latince" and "İtalyanca", share a stop
  languages: string[];
  coordinates: [number, number];
  // the word itself is shown at this stop
  isWord: boolean;
}

export interface Journey {
  // every language on the way, also those that have no place on the map
  languages: string[];
  stops: JourneyStop[];
}

const HOME = 'Türkçe';
const SAME_PLACE_KM = 200;

const distanceKm = ([lat1, lng1]: [number, number], [lat2, lng2]: [number, number]) => {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

const centerOf = ({ center, boundingBox: [south, west, north, east] }: Language): [number, number] =>
  center ?? [(south + north) / 2, (west + east) / 2];

const spell = (language: string) => LANGUAGE_SPELLINGS[language] ?? language;
const withoutDetails = (language: string) => language.replace(/\s*\(.*\)$/, '');

const sourcePatterns = new WeakMap<LanguageIndex, RegExp>();

// finds the first language in a sentence that is not its subject ("Fransızca sözcük ...")
const getSourcePattern = (index: LanguageIndex): RegExp => {
  const known = sourcePatterns.get(index);
  if (known) return known;

  const names = [
    ...[...index.values()].map((region) => region.language),
    ...Object.keys(LANGUAGE_REGIONS),
    ...Object.keys(LANGUAGE_SPELLINGS),
  ]
    // longest first, otherwise "Eski Türkçe" would be read as "Türkçe"
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'));

  const pattern = new RegExp(
    `(?:^|[^\\p{L}-])((?:(?:${LANGUAGE_VARIANTS.join('|')})[ -])*(?:${names.join('|')}))` +
      '(?!\\p{L}*(?: \\([^)]*\\))? (?:sözcük|fiil|deyim|biçim|kök)(?!\\p{L}))',
    'u'
  );
  sourcePatterns.set(index, pattern);
  return pattern;
};

// the text walks back from turkish, one step per sentence: "Fransızca théorie ... alıntıdır.
// Fransızca sözcük Geç Latince theoria ... alıntıdır." so the newest language comes first
const readSources = (text: string, index: LanguageIndex): string[] => {
  const pattern = getSourcePattern(index);
  return text
    .replace(/\((?:NOT|İlk)[^()]*(?:\([^()]*\)[^()]*)*\)/g, ' ')
    .split(/\.\s+(?=\p{Lu})/u)
    // relatives of the word and "see also" notes are not part of its way here
    .filter((sentence) => !/eş ?kökenli|bakınız/.test(sentence))
    .flatMap((sentence) => sentence.match(pattern)?.[1] ?? [])
    .map(spell);
};

// every language the word went through, oldest first and turkish last. the origin and transit
// columns decide both ends, the etymology text only fills in what lies between them
export const getJourneyLanguages = (word: Word, index: LanguageIndex): string[] => {
  const origin = spell(getWordLanguage(word, 'origin'));
  const transit = spell(getWordLanguage(word, 'immediate'));
  if (origin === UNKNOWN_LANGUAGE) return [];
  if (transit === UNKNOWN_LANGUAGE) return [origin, HOME];

  const originRegion = findRegion(index, origin);
  const transitRegion = findRegion(index, transit);
  let between: string[] = [];
  if (origin !== transit && originRegion && transitRegion && word.etymology_text) {
    const sources = readSources(word.etymology_text, index);
    const regions = sources.map((name) => findRegion(index, name));
    const start = regions.indexOf(transitRegion);
    let end = regions.lastIndexOf(originRegion);
    // reconstructed languages are only named in notes, so everything before them is on the way. any other
    // origin is missing because the word is a compound, and then the last source is merely its first part
    if (end < 0 && origin.startsWith('Proto-')) end = sources.length;
    if (start >= 0) between = sources.slice(start + 1, end).reverse();
  }

  const middle = [...new Set(between)].filter((name) => name !== origin && name !== transit);
  return [origin, ...middle, transit, HOME].filter(
    (name, i, all) => i === 0 || withoutDetails(name) !== withoutDetails(all[i - 1])
  );
};

// null when the word was born in turkish or its way is unknown
export const buildJourney = (word: Word, index: LanguageIndex, mode: LanguageMode): Journey | null => {
  const languages = getJourneyLanguages(word, index);
  const stops: (JourneyStop & { regions: Language[] })[] = [];

  for (const name of languages) {
    const region = findRegion(index, name);
    if (!region) continue;

    const coordinates = centerOf(region);
    const previous = stops.at(-1);
    if (previous && distanceKm(previous.coordinates, coordinates) < SAME_PLACE_KM) {
      previous.languages.push(name);
      previous.regions.push(region);
    } else {
      stops.push({ languages: [name], regions: [region], coordinates, isWord: false });
    }
  }

  if (stops.length < 2) return null;

  // the line passes through the word itself, not through the middle of its region
  const wordRegion = findWordRegion(word, index, mode);
  const placed = placeWord(word, index, mode);
  const own = (mode === 'origin' ? stops : [...stops].reverse()).find((stop) => stop.regions.some((region) => region === wordRegion));
  if (own && placed) {
    own.coordinates = placed.coordinates;
    own.isWord = true;
  }

  return { languages, stops: stops.map(({ languages, coordinates, isWord }) => ({ languages, coordinates, isWord })) };
};
