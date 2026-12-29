import type { NextApiRequest, NextApiResponse } from 'next';
import { loadTdkEntries } from '../../lib/tdk';

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const { word } = req.query;

  if (typeof word !== 'string' || !word.trim() || word.length > 64) {
    return res.status(400).json({ error: 'Word parameter is missing or invalid.' });
  }

  try {
    const entries = await loadTdkEntries(word);
    if (!entries) return res.status(404).json({ entries: [] });

    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=43200');
    return res.status(200).json({ entries });

  } catch (error) {
    console.error('TDK API Proxy Hatası:', error);
    return res.status(500).json({ error: 'TDK sözlüğüne şu anda ulaşılamıyor. Lütfen tekrar deneyin.' });
  }
}
