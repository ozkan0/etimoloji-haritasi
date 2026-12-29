export const OTTOMAN_START = 1300;
export const OTTOMAN_END = 1928;

// undated words are counted as modern
export const periodOf = (year: number | null | undefined): string => {
  if (typeof year === 'number') {
    if (year < OTTOMAN_START) return 'Osmanlı Öncesi';
    if (year <= OTTOMAN_END) return 'Osmanlı';
  }
  return 'Cumhuriyet';
};
