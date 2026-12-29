import type { Word } from '../../types/types';

let nextId = 1;

export const makeWord = (word: string, details: Partial<Word> = {}): Word => ({
  id: nextId++,
  word,
  originLanguage: 'Arapça',
  period: 'Osmanlı',
  source: 'TDK',
  date: 1500,
  etymology_text: `${word} kökeni`,
  ...details,
});

export const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};
