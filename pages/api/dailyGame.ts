import type { NextApiRequest, NextApiResponse } from 'next';
import { DailyGame, secondsUntilTomorrow, todayInTurkey } from '../../lib/dailyGame';
import { createGame } from '../../lib/gameQuestions';

export const config = { maxDuration: 30 };

// every server works out the questions once a day, also for requests that skip the cdn
let latest: { date: string; game: Promise<DailyGame> } | null = null;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Method not allowed' });
  }

  // read once: a game that is finished after midnight must not be cached for the new day
  const now = Date.now();
  const date = todayInTurkey(now);

  try {
    if (latest?.date !== date) latest = { date, game: createGame(date) };
    const game = await latest.game;
    res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${secondsUntilTomorrow(now)}`);
    return res.status(200).json(game);
  } catch (error) {
    latest = null;
    console.error('Error creating the daily game:', error);
    return res.status(500).json({ error: 'Bugünün kelimeleri yüklenemedi.' });
  }
}
