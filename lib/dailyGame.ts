import { readStorage, writeStorage } from './storage';

export interface GameQuestion {
  id: number | string;
  word: string;
  hint: string;
  options: string[];
  answer: string;
  // every language the word went through, oldest first and turkish last
  journey: string[];
}

export interface DailyGame {
  // the day in turkey, "2026-12-23"
  date: string;
  questions: GameQuestion[];
}

export interface GameProgress {
  game: DailyGame;
  answers: string[];
  // days finished in a row, the last one being finishedOn
  streak: number;
  finishedOn: string | null;
}

const STORAGE_KEY = 'etim_daily_game';
const DAY_MS = 24 * 60 * 60 * 1000;
// turkey has no summer time
const TURKEY_OFFSET_MS = 3 * 60 * 60 * 1000;

export const todayInTurkey = (now = Date.now()): string => new Date(now + TURKEY_OFFSET_MS).toISOString().slice(0, 10);

export const secondsUntilTomorrow = (now = Date.now()): number =>
  Math.ceil((DAY_MS - ((now + TURKEY_OFFSET_MS) % DAY_MS)) / 1000);

const dayBefore = (date: string): string => new Date(Date.parse(date) - DAY_MS).toISOString().slice(0, 10);

export const readProgress = (): GameProgress | null => {
  try {
    const progress = JSON.parse(readStorage(STORAGE_KEY) ?? '');
    return Array.isArray(progress?.answers) && Array.isArray(progress.game?.questions) ? progress : null;
  } catch {
    return null;
  }
};

// a game that was already started goes on where it stopped
export const startGame = (game: DailyGame): GameProgress => {
  const saved = readProgress();
  if (saved?.game.date === game.date) return saved;
  return { game, answers: [], streak: saved?.streak ?? 0, finishedOn: saved?.finishedOn ?? null };
};

export const saveAnswer = (progress: GameProgress, answer: string): GameProgress => {
  const { date, questions } = progress.game;
  const next = { ...progress, answers: [...progress.answers, answer] };
  if (next.answers.length === questions.length) {
    next.streak = progress.finishedOn === dayBefore(date) ? progress.streak + 1 : 1;
    next.finishedOn = date;
  }
  writeStorage(STORAGE_KEY, JSON.stringify(next));
  return next;
};

export const formatDay = (date: string): string =>
  new Date(date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', timeZone: 'UTC' });

export const shareText = ({ game, answers }: GameProgress, url: string): string => {
  const squares = game.questions.map(({ answer }, i) => (answers[i] === answer ? '🟩' : '🟥')).join('');
  return `Etimoloji Haritası, ${formatDay(game.date)}\n${squares}\n${url}`;
};
