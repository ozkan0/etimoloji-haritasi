import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin as supabase } from '../../lib/supabaseAdmin';
import { isRateLimited } from '../../lib/rateLimit';
import { anonymousSessionId } from '../../lib/session';

const VALID_TYPES = ['report', 'suggestion'];
const VALID_CATEGORIES = [
  'wrong_origin', 'wrong_language', 'typo', 'wrong_meaning', 'bug', 'other',
  'better_meaning', 'add_source', 'etymology_detail',
];

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  const { type, category, description, wordId, wordName, userAgent } = req.body ?? {};

  if (!VALID_TYPES.includes(type) || !VALID_CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Geçersiz bildirim türü veya kategorisi.' });
  }

  if (typeof wordName !== 'string' || !wordName.trim()) {
    return res.status(400).json({ error: 'Geçersiz kelime.' });
  }

  if (typeof wordId !== 'number' && typeof wordId !== 'string') {
    return res.status(400).json({ error: 'Geçersiz kelime.' });
  }

  const safeDescription = typeof description === 'string' ? description.slice(0, 1000) : '';
  const safeWordName = wordName.slice(0, 100);
  const safeUserAgent = typeof userAgent === 'string' ? userAgent.slice(0, 256) : '';

  // userAgent comes from the request body, so the limit must not depend on it
  if (await isRateLimited(`feedback:${anonymousSessionId(req)}`, 5, 60_000)) {
    return res.status(429).json({ error: 'Çok fazla bildirim gönderdiniz. Lütfen biraz sonra tekrar deneyin.' });
  }

  try {
    const { error } = await supabase
      .from('submissions')
      .insert([
        {
          type,
          category,
          description: safeDescription,
          word_id: wordId,
          word_name: safeWordName,
          session_id: anonymousSessionId(req, safeUserAgent),
          user_agent: safeUserAgent,
        },
      ]);

    if (error) throw error;

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Feedback Error:', error);
    return res.status(500).json({ error: 'Bildirim gönderilemedi. Lütfen tekrar deneyin.' });
  }
}
