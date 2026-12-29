import crypto from 'crypto';
import type { NextApiRequest } from 'next';
import { clientIpFrom } from './rateLimit';

// visitor id that changes every day. keyed with a server secret, otherwise the ip could be guessed back from the hash
export const anonymousSessionId = (req: NextApiRequest, userAgent = ''): string => {
  const ip = clientIpFrom(req.headers['x-forwarded-for'], req.socket.remoteAddress);
  const today = new Date().toISOString().split('T')[0];
  return crypto
    .createHmac('sha256', process.env.SUPABASE_SECRET_KEY ?? '')
    .update(`${ip}-${userAgent}-${today}`)
    .digest('hex')
    .substring(0, 16);
};
