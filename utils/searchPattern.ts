import { normalizeTurkish } from './normalizeTurkish';

const LETTER_VARIANTS: Record<string, string> = {
  a: '[aâ]',
  c: '[cç]',
  g: '[gğ]',
  i: '[iıîİI]',
  o: '[oö]',
  s: '[sş]',
  u: '[uüû]',
};

// regex that finds a word no matter how its turkish letters are typed: "goz" matches "göz"
export const searchPattern = (query: string): string =>
  normalizeTurkish(query).replace(/[a-z]/g, (letter) => LETTER_VARIANTS[letter] ?? letter);
