import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin as supabase } from '../../lib/supabaseAdmin';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  try {
    const { data, error } = await supabase.rpc('get_distinct_languages');
    if (error) throw error;

    const originSet = new Set<string>((data?.origins ?? []).map((l: string) => l.trim()));
    const immediateSet = new Set<string>((data?.immediates ?? []).map((l: string) => l.trim()));

    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');

    return res.status(200).json({
      origins: Array.from(originSet).sort((a, b) => a.localeCompare(b, 'tr')),
      immediates: Array.from(immediateSet).sort((a, b) => a.localeCompare(b, 'tr')),
    });
  } catch (error) {
    console.error('Error fetching distinct languages:', error);
    const message = error instanceof Error ? error.message : 'Error fetching languages';
    return res.status(500).json({ error: `Internal server error: ${message}` });
  }
}
