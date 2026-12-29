import type { WordFilters } from '../types/types';
import { ALL_LANGUAGES, ALL_PERIODS, normalizePeriodLabel } from './constants';
import { findRegion, LanguageIndex } from './mapWords';
import { periodOf } from './periods';

// how many words entered turkish from a language in a year, null for undated words
export type YearCount = [year: number | null, count: number];

export interface WordCounts {
  origin: Record<string, YearCount[]>;
  immediate: Record<string, YearCount[]>;
}

export interface RegionShape {
  name: string;
  // entries of data/languages.json that share this shape
  languages: string[];
  // borders as [lat, lng, step lat, step lng, ...] in hundredths of a degree, a third of the size of plain points
  rings?: number[][];
  // languages without a country of their own get a soft circle instead of borders
  center?: [number, number];
  radiusKm?: number;
}

export const decodeRing = (steps: number[]): [number, number][] => {
  const points: [number, number][] = [];
  let lat = 0;
  let lng = 0;
  for (let i = 0; i < steps.length; i += 2) {
    lat += steps[i];
    lng += steps[i + 1];
    points.push([lat / 100, lng / 100]);
  }
  return points;
};

// a region gets the next colour from this many words on
export const REGION_STEPS = [1, 10, 100, 1000];

export const regionStep = (words: number): number => REGION_STEPS.filter((from) => words >= from).length;

// words per entry of data/languages.json, under the same rules as the words on the map
export const countByRegion = (
  counts: WordCounts,
  index: LanguageIndex,
  filters: WordFilters,
  maxYear: number
): Map<string, number> => {
  const totals = new Map<string, number>();

  for (const [language, years] of Object.entries(counts[filters.mode])) {
    if (filters.language !== ALL_LANGUAGES && language !== filters.language) continue;
    const region = findRegion(index, language)?.language;
    if (!region) continue;

    let total = totals.get(region) ?? 0;
    for (const [year, count] of years) {
      if (year !== null && year > maxYear) continue;
      if (filters.period !== ALL_PERIODS && normalizePeriodLabel(periodOf(year)) !== filters.period) continue;
      total += count;
    }
    if (total > 0) totals.set(region, total);
  }
  return totals;
};
