// kar/kâr or kus/kuş are different words, so turkish letters stay in the key.
// the prefix skips rows saved under the old keys, where such words shared one row.
export const wordCacheKey = (word: string): string => `tr:${word.trim().toLocaleLowerCase('tr-TR')}`;
