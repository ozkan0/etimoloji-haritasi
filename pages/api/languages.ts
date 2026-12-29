import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin as supabase } from '../../lib/supabaseAdmin';

const uniqueSorted = (languages: (string | null)[] | null | undefined): string[] =>
  [...new Set((languages ?? []).map((l) => l?.trim() ?? '').filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  try {
    const { data, error } = await supabase.rpc('get_distinct_languages');
    if (error) throw error;

    // new languages only appear when the word table is re-imported
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');

    return res.status(200).json({
      origins: uniqueSorted(data?.origins),
      immediates: uniqueSorted(data?.immediates),
    });
  } catch (error) {
    console.error('Error fetching distinct languages:', error);
    return res.status(500).json({ error: 'Diller şu anda yüklenemiyor.' });
  }
}
