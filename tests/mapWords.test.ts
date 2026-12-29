import { describe, expect, it } from 'vitest';
import languages from '../data/languages.json';
import { ALL_LANGUAGES, ALL_PERIODS } from '../lib/constants';
import { buildLanguageIndex, findRegion, placeWord, selectMapWords } from '../lib/mapWords';
import type { Language, Word, WordFilters } from '../types/types';
import { makeWord } from './helpers/words';

const index = buildLanguageIndex(languages as unknown as Language[]);
const noFilters: WordFilters = { language: ALL_LANGUAGES, period: ALL_PERIODS, mode: 'origin' };

const select = (words: Word[], filters: Partial<WordFilters> = {}, limits = {}) =>
  selectMapWords(words, index, { ...noFilters, ...filters }, { maxYear: 2026, limitPerLang: 5, ...limits });
const names = (words: Word[]) => words.map((word) => word.word);

describe('selectMapWords', () => {
  it('limits every region separately', () => {
    const words = [makeWord('a1'), makeWord('a2'), makeWord('a3'), makeWord('f1', { originLanguage: 'Farsça' })];
    expect(names(select(words, {}, { limitPerLang: 2 }))).toEqual(['a1', 'a2', 'f1']);

    const greek = ['Yunanca', 'Eski Yunanca', 'Orta Yunanca'].map((originLanguage, i) => makeWord(`y${i + 1}`, { originLanguage }));
    expect(names(select(greek, {}, { limitPerLang: 2 }))).toEqual(['y1', 'y2']);
  });

  it('shows words up to the chosen year, and undated words always', () => {
    const words = [makeWord('eski', { date: 1300 }), makeWord('yeni', { date: '1901' }), makeWord('tarihsiz', { date: undefined })];
    expect(names(select(words, {}, { maxYear: 1500 }))).toEqual(['eski', 'tarihsiz']);
  });

  it('filters by period and by language', () => {
    const words = [makeWord('a', { period: 'Cumhuriyet' }), makeWord('b'), makeWord('c', { originLanguage: 'Farsça' })];
    expect(names(select(words, { period: 'Osmanlı' }))).toEqual(['b', 'c']);
    expect(names(select(words, { period: 'Osmanlı', language: 'Farsça' }))).toEqual(['c']);
  });

  it('uses the transit language in transit mode', () => {
    const words = [makeWord('a', { immediateSourceLanguage: 'Fransızca' }), makeWord('b', { immediateSourceLanguage: 'Farsça' })];
    expect(names(select(words, { mode: 'immediate', language: 'Fransızca' }))).toEqual(['a']);
    expect(names(select(words, { mode: 'origin', language: 'Arapça' }))).toEqual(['a', 'b']);
  });

  it('skips languages that have no place on the map', () => {
    expect(select([makeWord('a', { originLanguage: 'Klingonca' }), makeWord('b', { originLanguage: '' })])).toEqual([]);
  });

  it('puts related languages into the region they belong to', () => {
    const [word] = select([makeWord('a', { originLanguage: 'Karahanlıca' })]);
    const [south, west, north, east] = index.get('eski türkçe')!.boundingBox;
    expect(word.coordinates[0]).toBeGreaterThanOrEqual(south);
    expect(word.coordinates[0]).toBeLessThanOrEqual(north);
    expect(word.coordinates[1]).toBeGreaterThanOrEqual(west);
    expect(word.coordinates[1]).toBeLessThanOrEqual(east);
  });

  it('gives a word the same place every time', () => {
    const word = makeWord('kitap');
    expect(select([word])[0].coordinates).toEqual(select([makeWord('başka'), word])[1].coordinates);
    expect(placeWord(word, index, 'origin')?.coordinates).toEqual(select([word])[0].coordinates);
  });
});

describe('findRegion', () => {
  it.each([
    ['Eski Yunanca', 'Yunanca'],
    ['Orta Yüksek Almanca', 'Almanca'],
    ['İtalyanca (Sicilya)', 'İtalyanca'],
    ['Nahuatl (Aztek dili)', 'Nahuatl'],
    ['ARAPÇA', 'Arapça'],
  ])('puts %s into the region of %s', (language, region) => {
    expect(findRegion(index, language)?.language).toBe(region);
  });

  it.each(['Klingonca', 'Eski', '', '(?)'])('knows no region for %j', (language) => {
    expect(findRegion(index, language)).toBeUndefined();
  });
});

describe('placeWord', () => {
  it('falls back to the origin when the transit language is missing or has no place', () => {
    const atOrigin = placeWord(makeWord('a', { id: 7 }), index, 'origin')?.coordinates;
    expect(placeWord(makeWord('a', { id: 7 }), index, 'immediate')?.coordinates).toEqual(atOrigin);
    expect(placeWord(makeWord('a', { id: 7, immediateSourceLanguage: 'Klingonca' }), index, 'immediate')?.coordinates).toEqual(atOrigin);
  });

  it('returns null when neither language has a place', () => {
    expect(placeWord(makeWord('a', { originLanguage: 'Klingonca' }), index, 'origin')).toBeNull();
  });
});
