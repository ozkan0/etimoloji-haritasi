import { UNKNOWN_LANGUAGE } from './constants';
import type { YearCount } from './regions';

export interface LanguageTotal {
  label: string;
  value: number;
}

// languages with fewer words share a bar
const RARE = 5;

const sum = (totals: LanguageTotal[]): number => totals.reduce((total, { value }) => total + value, 0);

// most words first, then the rare languages and the words of unknown origin
export const rankLanguages = (counts: Record<string, YearCount[]>): LanguageTotal[] => {
  const totals = Object.entries(counts).map(([label, years]) => ({ label, value: years.reduce((total, [, count]) => total + count, 0) }));
  const known = totals.filter(({ label }) => label !== UNKNOWN_LANGUAGE);
  const rare = known.filter(({ value }) => value < RARE);
  return [
    ...known.filter(({ value }) => value >= RARE).sort((a, b) => b.value - a.value),
    ...(rare.length > 0 ? [{ label: 'Diğer', value: sum(rare) }] : []),
    ...totals.filter(({ label }) => label === UNKNOWN_LANGUAGE),
  ];
};

export const countWords = (counts: Record<string, YearCount[]>): number => sum(rankLanguages(counts));
