import type { NextApiRequest, NextApiResponse } from 'next';
import { supabaseAdmin as supabase } from '../../lib/supabaseAdmin';
import crypto from 'crypto';

export const config = {
  api: {
    bodyParser: false,
  },
};

async function readJsonBody(req: NextApiRequest): Promise<Record<string, unknown> | null> {
  const chunks: Uint8Array[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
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

  const forwarded = req.headers['x-forwarded-for'];
  const ip = typeof forwarded === 'string' ? forwarded.split(/, /)[0] : req.socket.remoteAddress || 'unknown';

  const today = new Date().toISOString().split('T')[0];
  const secureSalt = process.env.NEXT_PUBLIC_SUPABASE_URL || 'salt';
  const sessionId = crypto.createHash('sha256').update(`${ip}-${safeUserAgent}-${today}-${secureSalt}`).digest('hex').substring(0, 16);

  try {
    const { error } = await supabase
      .from('analytics_events')
      .insert([
        {
          event_type: eventType,
          event_data: safeEventData,
          session_id: sessionId,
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
