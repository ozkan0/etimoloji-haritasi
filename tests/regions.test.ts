import { describe, expect, it } from 'vitest';
import languages from '../data/languages.json';
import regionShapes from '../data/regionShapes.json';
import { ALL_LANGUAGES, ALL_PERIODS } from '../lib/constants';
import { buildLanguageIndex } from '../lib/mapWords';
import { countByRegion, decodeRing, RegionShape, regionStep, WordCounts } from '../lib/regions';
import type { Language, WordFilters } from '../types/types';

const index = buildLanguageIndex(languages as unknown as Language[]);

const counts: WordCounts = {
  origin: {
    'Arapça': [[1100, 5], [1500, 20], [1950, 3], [null, 2]],
    'Eski Yunanca': [[1500, 4]],
    'Yunanca': [[1500, 1]],
    'Klingonca': [[1500, 9]],
  },
  immediate: { 'Fransızca': [[1950, 7]] },
};

const count = (filters: Partial<WordFilters> = {}, maxYear = 2026) =>
  Object.fromEntries(countByRegion(counts, index, { language: ALL_LANGUAGES, period: ALL_PERIODS, mode: 'origin', ...filters }, maxYear));

describe('countByRegion', () => {
  it('adds up the languages that share a region', () => {
    expect(count()).toEqual({ 'Arapça': 30, 'Yunanca': 5 });
    expect(count({ mode: 'immediate' })).toEqual({ 'Fransızca': 7 });
  });

  it('counts up to the chosen year, and undated words always', () => {
    expect(count({}, 1499)).toEqual({ 'Arapça': 7 });
  });

  it('follows the filters', () => {
    expect(count({ language: 'Eski Yunanca' })).toEqual({ 'Yunanca': 4 });
    expect(count({ period: 'O. Öncesi' })).toEqual({ 'Arapça': 5 });
    expect(count({ period: 'Osmanlı' })).toEqual({ 'Arapça': 20, 'Yunanca': 5 });
    expect(count({ period: 'Cumhuriyet' })).toEqual({ 'Arapça': 5 });
  });
});

it.each([[0, 0], [1, 1], [9, 1], [10, 2], [100, 3], [999, 3], [1000, 4], [5000, 4]])('gives %i words colour %i', (words, step) => {
  expect(regionStep(words)).toBe(step);
});

describe('data/regionShapes.json', () => {
  const shapes = regionShapes as RegionShape[];

  it('has one shape for every language on the map', () => {
    const drawn = shapes.flatMap((shape) => shape.languages);
    expect(drawn.toSorted()).toEqual(languages.map(({ language }) => language).toSorted());
    expect(new Set(drawn).size).toBe(drawn.length);
  });

  it('has something to draw for each of them', () => {
    expect(shapes.filter(({ rings, center, radiusKm }) => !rings?.length && !(center && radiusKm)).map(({ name }) => name)).toEqual([]);
  });

  it('has no outline that jumps across the map at the date line', () => {
    const jumping = shapes.filter(({ rings = [] }) =>
      rings.map(decodeRing).some((ring) => ring.some(([, lng], i) => Math.abs(lng - ring.at(i - 1)![1]) > 90))
    );
    expect(jumping.map(({ name }) => name)).toEqual([]);
  });
});

it('reads outlines that are stored as steps', () => {
  expect(decodeRing([4100, 2900, -50, 25, 0, -100])).toEqual([[41, 29], [40.5, 29.25], [40.5, 28.25]]);
});
