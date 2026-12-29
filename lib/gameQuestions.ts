import languages from '../data/languages.json';
import { wordService } from '../services/wordService';
import type { Language, Word } from '../types/types';
import type { TdkEntry, TdkMeaning } from './api';
import type { DailyGame, GameQuestion } from './dailyGame';
import { getJourneyLanguages } from './journey';
import { buildLanguageIndex, findRegion, getWordLanguage } from './mapWords';
import { loadTdkEntries } from './tdk';

// the languages the game asks for, and words that would give them away in a meaning
const LANGUAGES: Record<string, string> = {
  'Arapça': 'arap|arabistan',
  'Fransızca': 'frans',
  'Farsça': 'fars|iran',
  'İngilizce': 'ingil',
  'İtalyanca': 'italya',
  'Yunanca': 'yunan|rum',
  'Latince': 'latin',
  'Almanca': 'alman',
  'Ermenice': 'ermeni',
  'İspanyolca': 'ispany',
  'Rusça': 'rus',
  'Moğolca': 'moğol',
  'Japonca': 'japon',
  'Macarca': 'macar',
};
const LANGUAGE_NAMES = Object.keys(LANGUAGES);

const QUESTION_COUNT = 5;
const WRONG_OPTIONS = 3;
const MAX_PER_LANGUAGE = 2;
const SAMPLE_SIZE = 1000;

// dictionary lookups at the same time, and rounds of them before another language is tried
const LOOKUPS = 4;
const ROUNDS = 3;
const COMMON = 2;

// tdk is not always reachable. each lookup gets this long, and all of them together
const LOOKUP_TIME_MS = 3000;
const TDK_TIME_MS = 9000;

// labels of senses that few people use, and of those that do not belong in a quiz
const RARE = /eskimiş|ağız|teklifsiz/;
const RUDE = /argo|kaba|hakaret/;

interface Candidate {
  word: Word;
  hint: string;
  // how common the word is, 1 to 3
  score: number;
}

const index = buildLanguageIndex(languages as Language[]);
const lower = (text: string) => text.toLocaleLowerCase('tr-TR');
const transitOf = (word: Word) => getWordLanguage(word, 'immediate');

// the same numbers for the same seed, so every server comes up with the same game
const createRandom = (seed: string) => {
  let state = 0;
  for (const letter of seed) state = (Math.imul(state, 31) + letter.charCodeAt(0)) | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
};

// in random order, those with a bigger weight tend to come first
const shuffle = <T>(random: () => number, items: T[], weightOf: (item: T) => number = () => 1): T[] =>
  items
    .map((item) => ({ item, rank: random() ** (1 / weightOf(item)) }))
    .sort((a, b) => b.rank - a.rank)
    .map(({ item }) => item);

// every day has its own words until the whole table had its turn
const fetchSample = async (date: string): Promise<Word[]> => {
  const day = Date.parse(date) / 86400000;
  const samples = Math.max(1, Math.floor((await wordService.getWordCount()) / SAMPLE_SIZE));
  const words = await wordService.fetchShuffledWords(`oyun-${Math.floor(day / samples)}`, (day % samples) * SAMPLE_SIZE, SAMPLE_SIZE);
  return words.filter((word) => transitOf(word) in LANGUAGES && word.word.length > 2 && word.word === lower(word.word));
};

const isRare = ({ type = '' }: TdkMeaning): boolean => RARE.test(type);
const isRude = ({ type = '' }: TdkMeaning): boolean => RUDE.test(type);

const getHint = ({ meanings }: TdkEntry): string => {
  // "► biçim (II)" only points to another entry
  const explained = meanings.slice(0, 3).find((meaning) => !isRare(meaning) && !meaning.text.startsWith('►')) ?? meanings[0];
  return explained.text.replace(/^►\s*/, '').replace(/\s*\([IVX]+\)$/, '');
};

const givesAway = (hint: string, language: string): boolean =>
  new RegExp(`(?<!\\p{L})(?:${LANGUAGES[language]})`, 'u').test(lower(hint));

// null when the word would make an unfair or a dull question
const rateByTdk = (word: Word, entries: TdkEntry[] | null): Candidate | null => {
  // words that are spelled the same can come from different languages
  if (entries?.length !== 1 || entries[0].word !== word.word) return null;

  const [entry] = entries;
  const language = transitOf(word);
  const hint = getHint(entry);
  // both dictionaries have to agree on the answer
  if (findRegion(index, entry.origin.split(' ')[0]) !== findRegion(index, language)) return null;
  if (isRare(entry.meanings[0]) || entry.meanings.some(isRude) || givesAway(hint, language)) return null;

  // common words have an example, and idioms and compounds of their own
  const phrases = entry.phrases ?? 0;
  const score = (entry.example ? 1 : 0) + (phrases > 0 ? 1 : 0) + (phrases > 2 ? 1 : 0);
  return score > 0 ? { word, hint, score } : null;
};

// our own texts quote a meaning too: 'Arapça ˁazl “görevden alma” sözcüğünden alıntıdır'
const rateByText = async (word: Word): Promise<Candidate | null> => {
  const text = (await wordService.fetchWordById(word.id))?.etymology_text ?? '';
  const language = transitOf(word);
  const [, source, meaning] = text.match(new RegExp(`^(?:Yeni )?${language} ([^“]*)“([^”]+)” sözcüğünden alıntıdır`)) ?? [];
  // "Fransızca exclusif veya İngilizce exclusive" has two right answers
  if (!meaning || source.includes(' veya ')) return null;

  // the first of "1. yürüyüş, yürüme, 2. yürü!"
  const hint = meaning.replace(/^1\.\s*/, '').split(/,?\s*2\.\s/)[0];
  return hint === word.word || givesAway(hint, language) ? null : { word, hint, score: COMMON };
};

// words that were looked up leave the list, those that are not common enough are kept as spares
const findCommonWord = async (
  words: Word[],
  spares: Candidate[],
  rate: (word: Word) => Promise<Candidate | null>
): Promise<Candidate | undefined> => {
  for (let round = 0; round < ROUNDS && words.length > 0; round++) {
    const candidates = (await Promise.all(words.splice(0, LOOKUPS).map(rate)))
      .filter((candidate) => candidate !== null)
      .sort((a, b) => b.score - a.score);
    if (candidates[0]?.score >= COMMON) return candidates[0];
    spares.push(...candidates);
  }
  return undefined;
};

export const createGame = async (date: string): Promise<DailyGame> => {
  const random = createRandom(date);
  const sample = await fetchSample(date);
  const words = new Map(LANGUAGE_NAMES.map((name) => [name, sample.filter((word) => transitOf(word) === name)]));
  // a third of the loanwords are arabic. the square root gives the other languages more turns
  const weights = new Map(LANGUAGE_NAMES.map((name) => [name, Math.sqrt(words.get(name)!.length + 1)]));
  const inTurn = (names: string[]) => shuffle(random, names, (name) => weights.get(name)!);

  // when tdk is down or too slow, the game goes on with our own texts
  const deadline = Date.now() + TDK_TIME_MS;
  let lostRequests = 0;
  const rate = async (word: Word): Promise<Candidate | null> => {
    if (lostRequests >= LOOKUPS || Date.now() > deadline) return rateByText(word);
    try {
      return rateByTdk(word, await loadTdkEntries(word.word, LOOKUP_TIME_MS));
    } catch {
      lostRequests++;
      return null;
    }
  };

  const spares: Candidate[] = [];
  const questions: GameQuestion[] = [];
  const isOpen = (name: string) => questions.filter(({ answer }) => answer === name).length < MAX_PER_LANGUAGE;

  while (questions.length < QUESTION_COUNT) {
    let found: Candidate | undefined;
    for (const name of inTurn(LANGUAGE_NAMES.filter(isOpen))) {
      found = await findCommonWord(words.get(name)!, spares, rate);
      if (found) break;
    }
    if (!found) {
      const spare = spares.findIndex(({ word }) => isOpen(transitOf(word)));
      if (spare < 0) throw new Error(`No suitable words for the daily game of ${date}`);
      [found] = spares.splice(spare, 1);
    }

    const answer = transitOf(found.word);

    // the way of the word is told in its text. a language it went through would not be a wrong answer
    const word = (await wordService.fetchWordById(found.word.id)) ?? found.word;
    const journey = getJourneyLanguages(word, index);
    const regions = journey.map((name) => findRegion(index, name));
    const wrong = LANGUAGE_NAMES.filter((name) => !regions.includes(findRegion(index, name)));

    questions.push({
      id: word.id,
      word: word.word,
      hint: found.hint,
      options: shuffle(random, [answer, ...inTurn(wrong).slice(0, WRONG_OPTIONS)]),
      answer,
      journey,
    });
  }
  return { date, questions };
};
