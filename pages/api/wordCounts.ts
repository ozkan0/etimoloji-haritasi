import type { NextApiRequest, NextApiResponse } from 'next';
import { UNKNOWN_LANGUAGE } from '../../lib/constants';
import type { WordCounts, YearCount } from '../../lib/regions';
import { supabaseAdmin as supabase } from '../../lib/supabaseAdmin';

// postgrest caps responses at 1000 rows
const PAGE_SIZE = 1000;

const createCounter = () => {
  const languages = new Map<string, Map<number | null, number>>();
  return {
    add: (language: string | null, year: number | null) => {
      const name = language?.trim() || UNKNOWN_LANGUAGE;
      let years = languages.get(name);
      if (!years) languages.set(name, (years = new Map()));
      years.set(year, (years.get(year) ?? 0) + 1);
    },
    toJSON: (): Record<string, YearCount[]> =>
      Object.fromEntries([...languages].map(([language, years]) => [language, [...years]])),
  };
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  try {
    const { count, error: countError } = await supabase.from('words_db').select('id', { count: 'exact', head: true });
    if (countError) throw countError;

    const pages = await Promise.all(
      Array.from({ length: Math.ceil((count ?? 0) / PAGE_SIZE) }, (_, page) =>
        supabase
          .from('words_db')
          .select('originLanguage, immediateLanguage, oldestDate')
          .order('id', { ascending: true })
          .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1)
      )
    );

    const origin = createCounter();
    const immediate = createCounter();
    for (const { data, error } of pages) {
      if (error) throw error;
      for (const { originLanguage, immediateLanguage, oldestDate } of data) {
        origin.add(originLanguage, oldestDate);
        immediate.add(immediateLanguage, oldestDate);
      }
    }

    const counts: WordCounts = { origin: origin.toJSON(), immediate: immediate.toJSON() };
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json(counts);
  } catch (error) {
    console.error('Error counting words:', error);
    return res.status(500).json({ error: 'Kelime sayıları şu anda yüklenemiyor.' });
  }
}
