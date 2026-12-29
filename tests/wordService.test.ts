import { describe, expect, it, vi } from 'vitest';
import { ALL_LANGUAGES, ALL_PERIODS } from '../lib/constants';
import { wordService } from '../services/wordService';
import { createDatabase } from './helpers/database';
import { databaseDown, mockNetwork } from './helpers/network';

const row = (id: number, details = {}) => ({ id, word: `kelime${id}`, originLanguage: 'Arapça', immediateLanguage: 'Farsça', oldestDate: 1500, ...details });

describe('word periods', () => {
  it.each([
    [1299, 'O. Öncesi'],
    [1300, 'Osmanlı'],
    [1928, 'Osmanlı'],
    [1929, 'Cumhuriyet'],
    ['1310 yılından önce', 'Osmanlı'],
    [null, 'Cumhuriyet'],
  ])('puts %j into %s', async (oldestDate, period) => {
    mockNetwork(() => [row(1, { oldestDate })]);
    expect((await wordService.fetchWordById(1))?.period).toBe(period);
  });
});

describe('fetchWordByExact', () => {
  const { answer } = createDatabase({ words_db: [row(1, { word: 'kar' }), row(2, { word: 'kitap' })] });

  it.each(['%', '*', 'k_r', 'ki%'])('does not treat %s as a wildcard', async (text) => {
    mockNetwork(answer);
    expect(await wordService.fetchWordByExact(text)).toBeNull();
  });

  it('finds a word whatever its case', async () => {
    mockNetwork(answer);
    expect((await wordService.fetchWordByExact(' Kitap '))?.id).toBe(2);
  });
});

describe('fetchShuffledWords', () => {
  it('splits big requests, because the database returns 1000 rows at most', async () => {
    const calls = mockNetwork(({ body }) => [row((body as { page_offset: number }).page_offset)]);
    const words = await wordService.fetchShuffledWords('seed', 100, 1500);
    // they are sent at the same time, so only the order of the results is fixed
    expect(calls).toHaveLength(2);
    expect(calls.map((call) => call.body)).toEqual(
      expect.arrayContaining([
        { seed: 'seed', page_offset: 100, n: 1000 },
        { seed: 'seed', page_offset: 1100, n: 500 },
      ])
    );
    expect(words.map((word) => word.id)).toEqual([100, 1100]);
  });
});

describe('fetchFilteredWords', () => {
  // words of the republic era only start after the first 1000 rows
  const rows = Array.from({ length: 2500 }, (_, i) => row(i + 1, { oldestDate: i < 1200 ? 1500 : 1950, originLanguage: i % 2 ? 'Arapça' : 'Fransızca' }));

  it('counts every match and loads one page at a time', async () => {
    mockNetwork(createDatabase({ words_db: rows }).answer);
    const first = await wordService.fetchFilteredWords(ALL_LANGUAGES, 'Cumhuriyet', 'origin');
    expect(first.total).toBe(1300);
    expect(first.words).toHaveLength(1000);

    const second = await wordService.fetchFilteredWords(ALL_LANGUAGES, 'Cumhuriyet', 'origin', first.words.length);
    expect(second.words).toHaveLength(300);
    const words = [...first.words, ...second.words];
    expect(new Set(words.map((word) => word.id)).size).toBe(1300);
    expect(words.every((word) => word.period === 'Cumhuriyet')).toBe(true);
  });

  it('combines language and period', async () => {
    mockNetwork(createDatabase({ words_db: rows }).answer);
    expect((await wordService.fetchFilteredWords('Fransızca', 'Cumhuriyet', 'origin')).total).toBe(650);
    expect((await wordService.fetchFilteredWords('Farsça', 'Cumhuriyet', 'immediate')).total).toBe(1300);
  });

  // the database has no periods, so both sides have to draw the same lines
  it.each([['O. Öncesi', [1]], ['Osmanlı', [2, 3]], ['Cumhuriyet', [4, 5]], [ALL_PERIODS, [1, 2, 3, 4, 5]]])('finds the words of %s', async (period, ids) => {
    mockNetwork(createDatabase({ words_db: [1299, 1300, 1928, 1929, null].map((oldestDate, i) => row(i + 1, { oldestDate })) }).answer);
    const { words } = await wordService.fetchFilteredWords(ALL_LANGUAGES, period, 'origin');
    expect(words.map((word) => word.id)).toEqual(ids);
    if (period !== ALL_PERIODS) expect(new Set(words.map((word) => word.period))).toEqual(new Set([period]));
  });
});

describe('searchWords', () => {
  const { answer } = createDatabase({ words_db: ['gündüz', 'açıkgöz', 'göz', 'gözlük'].map((word, i) => row(i + 1, { word })) });
  const search = async (query: string) => {
    const { words, total } = await wordService.searchWords(query);
    return { words: words.map((word) => word.word), total };
  };

  it('lists words that start with the query before those that contain it', async () => {
    mockNetwork(answer);
    expect(await search('goz')).toEqual({ words: ['göz', 'gözlük', 'açıkgöz'], total: 3 });
    expect(await search('GÖZLÜK')).toEqual({ words: ['gözlük'], total: 1 });
    expect(await search('kitap')).toEqual({ words: [], total: 0 });
  });

  it('does not bother the database without a letter to look for', async () => {
    const calls = mockNetwork(answer);
    expect(await search(' ?! ')).toEqual({ words: [], total: 0 });
    expect(calls).toHaveLength(0);
  });
});

describe('when the database fails', () => {
  it.each([
    ['fetchShuffledWords', () => wordService.fetchShuffledWords('seed', 0, 10)],
    ['searchWords', () => wordService.searchWords('kitap')],
    ['fetchFilteredWords', () => wordService.fetchFilteredWords(ALL_LANGUAGES, ALL_PERIODS, 'origin')],
  ])('%s rejects instead of returning an empty list', async (_name, request) => {
    mockNetwork(databaseDown);
    await expect(request()).rejects.toThrow('Supabase error');
  });

  it('optional content comes back empty', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockNetwork(databaseDown);
    expect(await wordService.fetchDailyWord()).toBeNull();
    expect(await wordService.fetchNewsItems()).toEqual([]);
    expect(await wordService.getWordCount()).toBe(0);
  });
});
