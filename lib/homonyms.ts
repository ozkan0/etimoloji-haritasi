import type { Word } from '../types/types';
import type { TdkEntry } from './api';
import { findRegion, getWordLanguage, LanguageIndex } from './mapWords';

const TURKIC_REGIONS = new Set(['Türkçe', 'Eski Türkçe', 'Orta Türkçe']);
const TURKIC = 'Türkçe';

// say nothing about what a word means
const FILLER_WORDS =
  'olan olarak için veya gibi kadar bulunan yapılan kullanılan verilen duyulan biçim biçiminde anlam anlamına kelime sözcük şeyin kendi türkçe';

const SAME_SOURCE_WORD = 10;
const SAME_TRANSIT = 2;
const SAME_ORIGIN = 1;
const SAME_MEANING = 8;
// entries closer to each other than this cannot be told apart
const CLEAR_LEAD = 1;

const lower = (text: string) => text.toLocaleLowerCase('tr-TR');

// cut to their first letters, so suffixes do not matter
const toStems = (text: string): string[] => (lower(text).match(/\p{L}{4,}/gu) ?? []).map((word) => word.slice(0, 5));
const fillers = new Set(toStems(FILLER_WORDS));
const stems = (text: string): Set<string> => new Set(toStems(text).filter((stem) => !fillers.has(stem)));

const splitWords = (text: string): string[] => lower(text).replaceAll('χ', 'ḫ').split(/[^\p{L}\p{M}ʿʾˁˀ-]+/u).filter(Boolean);

const languageGroup = (index: LanguageIndex, language: string): string | undefined => {
  const region = findRegion(index, language)?.language;
  return region && TURKIC_REGIONS.has(region) ? TURKIC : region;
};

// 0 to 1. a single shared word is a coincidence, and long texts share more words than short ones
const overlap = (meaning: Set<string>, known: Set<string>): number => {
  const shared = [...meaning].filter((stem) => known.has(stem)).length;
  return shared < 2 ? 0 : shared / (meaning.size + 3);
};

const createScore = (word: Word, index: LanguageIndex) => {
  const text = `${word.etymology_text ?? ''} ${word.formula ?? ''}`;
  const knownStems = stems(text);
  const words = splitWords(text);
  const knownPairs = new Set(words.slice(1).map((name, i) => `${words[i]} ${name}`));
  const origin = languageGroup(index, getWordLanguage(word, 'origin'));
  const transit = languageGroup(index, getWordLanguage(word, 'immediate')) ?? origin;

  return (entry: TdkEntry): number => {
    // "Fransızca cours": the language first, then the word it comes from. our own text writes it the same way
    const [language = '', ...sources] = splitWords(entry.origin);
    const group = language ? languageGroup(index, entry.origin.split(' ')[0]) : TURKIC;
    const meaning = stems(entry.meanings.slice(0, 3).map(({ text }) => text).join(' '));

    return (
      (sources.some((name) => knownPairs.has(`${language} ${name}`)) ? SAME_SOURCE_WORD : 0) +
      (group === undefined ? 0 : group === transit ? SAME_TRANSIT : group === origin ? SAME_ORIGIN : 0) +
      overlap(meaning, knownStems) * SAME_MEANING
    );
  };
};

// tells the entry our word is about from other words that are merely spelled the same.
// entries that cannot be told apart stay together in "own"
export const splitHomonyms = (entries: TdkEntry[], word: Word, index: LanguageIndex): { own: TdkEntry[]; others: TdkEntry[] } => {
  const scores = entries.map(createScore(word, index));
  const spelledTheSame = entries.map((entry) => lower(entry.word) === lower(word.word));

  // tdk also lists words that differ only in a circumflex. ours can be one of them ("hal" for "hâl"),
  // but only the source word is proof enough for that
  const candidates = entries.filter((_, i) => spelledTheSame[i] || scores[i] >= SAME_SOURCE_WORD);
  if (candidates.length === 0) return { own: entries.slice(0, 1), others: [] };

  const best = Math.max(...candidates.map((entry) => scores[entries.indexOf(entry)]));
  const own = candidates.filter((entry) => best - scores[entries.indexOf(entry)] < CLEAR_LEAD);
  return { own, others: entries.filter((entry, i) => spelledTheSame[i] && !own.includes(entry)) };
};
