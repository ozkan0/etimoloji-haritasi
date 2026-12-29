import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin as supabase } from '../../lib/supabaseAdmin';
import { anonymousSessionId } from '../../lib/session';

const MAX_BODY_BYTES = 8192;

export const config = {
  api: {
    bodyParser: false,
  },
};

async function readJsonBody(req: NextApiRequest): Promise<Record<string, unknown> | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of req) {
    const bytes = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    size += bytes.length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(bytes);
  }

  if (chunks.length === 0) {
    return null;
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  const payload = await readJsonBody(req);
  if (!payload) {
    return res.status(204).end();
  }

  const { eventType, eventData, userAgent } = payload;

  const VALID_EVENTS = ['word_view', 'ai_details_view', 'search', 'user_submission'];
  if (typeof eventType !== 'string' || !VALID_EVENTS.includes(eventType)) {
    return res.status(204).end();
  }

  const safeEventData = eventData && typeof eventData === 'object' ? eventData : {};
  if (JSON.stringify(safeEventData).length > 2048) {
    return res.status(204).end();
  }

  const safeUserAgent = typeof userAgent === 'string' ? userAgent.slice(0, 256) : '';

  try {
    const { error } = await supabase
      .from('analytics_events')
      .insert([
        {
          event_type: eventType,
          event_data: safeEventData,
          session_id: anonymousSessionId(req, safeUserAgent),
          user_agent: safeUserAgent,
        },
      ]);

    if (error) {
      console.error('Analytics Insert Error:', error);
    }

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Analytics Error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
