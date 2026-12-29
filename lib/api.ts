import { getGeminiKey } from './apiKey';
import type { DailyGame } from './dailyGame';
import type { WordCounts } from './regions';

export interface TdkMeaning {
  type?: string;
  text: string;
}

// words that are spelled the same but have different origins are separate entries
export interface TdkEntry {
  word: string;
  // "Fransızca passe", empty for native turkish words
  origin: string;
  meanings: TdkMeaning[];
  example?: string | null;
  // number of idioms and compounds it is part of
  phrases?: number;
}

// no entries when tdk does not know the word
export interface TdkResponse {
  entries: TdkEntry[];
}

interface AiResponse {
  details: string;
}

const meaningCache = new Map<string, TdkResponse>();
const pendingMeaningRequests = new Map<string, Promise<TdkResponse>>();

// carries a message from our own api, so it is safe to show to visitors
export class ApiError extends Error {}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new ApiError(errorData.error || `Sunucu hatası (${response.status}). Lütfen tekrar deneyin.`);
  }
  return response.json();
}

export const getWordMeaning = async (word: string): Promise<TdkResponse> => {
  const cacheKey = word.trim().toLocaleLowerCase('tr-TR');

  const cached = meaningCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const pending = pendingMeaningRequests.get(cacheKey);
  if (pending) {
    return pending;
  }

  const requestPromise = (async () => {
    try {
      const response = await fetch(`/api/getTdkMeaning?word=${encodeURIComponent(word)}`);

      const data = response.status === 404 ? { entries: [] } : await handleResponse<TdkResponse>(response);
      meaningCache.set(cacheKey, data);
      return data;
    } finally {
      pendingMeaningRequests.delete(cacheKey);
    }
  })();

  pendingMeaningRequests.set(cacheKey, requestPromise);
  return requestPromise;
};

let wordCounts: Promise<WordCounts> | null = null;

// the map and the statistics share one request
export const getWordCounts = (): Promise<WordCounts> => {
  wordCounts ??= fetch('/api/wordCounts')
    .then((response) => handleResponse<WordCounts>(response))
    .catch((error) => {
      wordCounts = null;
      throw error;
    });
  return wordCounts;
};

export const getDailyGame = async (): Promise<DailyGame> => handleResponse<DailyGame>(await fetch('/api/dailyGame'));

export const getAiEtymology = async (word: string): Promise<AiResponse> => {
  const headers: Record<string, string> = {};
  const userKey = getGeminiKey();
  if (userKey) {
    headers['x-gemini-key'] = userKey;
  }

  const response = await fetch(`/api/get-ai-details?word=${encodeURIComponent(word)}`, { headers });
  return handleResponse<AiResponse>(response);
};

export const submitFeedback = async (data: {
  type: 'report' | 'suggestion';
  category: string;
  description: string;
  wordId: number | string;
  wordName: string;
  userAgent: string;
}) => {
  const response = await fetch('/api/submitFeedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return handleResponse<{ success: boolean }>(response);
};