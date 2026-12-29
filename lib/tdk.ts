import { wordCacheKey } from '../utils/wordCacheKey';
import type { TdkEntry } from './api';
import { supabaseAdmin as supabase } from './supabaseAdmin';

const TDK_TIMEOUT_MS = 8000;

interface TdkRecord {
  madde?: string;
  // "Fransızca passe", empty for native turkish words
  lisan?: string | null;
  // "karakutu, kara gün": compounds, and idioms and proverbs
  birlesikler?: string | null;
  atasozu?: unknown[];
  anlamlarListe?: {
    anlam: string;
    ozelliklerListe?: { tam_adi: string }[];
    orneklerListe?: { ornek?: string | null }[];
  }[];
}

const lower = (text: string) => text.toLocaleLowerCase('tr-TR');

// null when tdk does not know the word. homonyms (yüz, kara) are separate records, and tdk ignores
// circumflexes when it searches: asking for "kâr" lists "kar" as well
export const parseTdkResponse = (data: unknown, word: string): TdkEntry[] | null => {
  if (!Array.isArray(data) || data.length === 0) return null;

  const entries = (data as TdkRecord[])
    .map(({ madde, lisan, birlesikler, atasozu, anlamlarListe = [] }) => ({
      word: madde?.trim() ?? word,
      origin: lisan?.trim() ?? '',
      meanings: anlamlarListe.map((sense) => ({
        type: (sense.ozelliklerListe ?? []).map((property) => property.tam_adi).join(', '),
        text: sense.anlam,
      })),
      example: anlamlarListe.map((sense) => sense.orneklerListe?.[0]?.ornek).find((text) => text?.trim()) ?? null,
      phrases: (birlesikler ? birlesikler.split(',').length : 0) + (atasozu?.length ?? 0),
    }))
    .filter((entry) => entry.meanings.length > 0);

  // capitals mark chemical symbols, towns and star signs: "At", "Han", "Yay"
  const words = entries.filter((entry) => entry.word === lower(entry.word));
  return words.length > 0 ? words : entries;
};

// null when nothing usable is cached. older rows hold a plain list of meanings and are fetched again
export const parseCachedEntries = (cached: string | null | undefined): TdkEntry[] | null => {
  try {
    const entries = JSON.parse(cached ?? '');
    return Array.isArray(entries) && entries.every((entry) => Array.isArray(entry?.meanings)) ? entries : null;
  } catch {
    return null;
  }
};

// from our own cache, otherwise from tdk. null when tdk does not know the word
export const loadTdkEntries = async (word: string, timeout = TDK_TIMEOUT_MS): Promise<TdkEntry[] | null> => {
  const cacheKey = wordCacheKey(word);
  const { data: cached } = await supabase
    .from('word_cache')
    .select('tdk_meaning')
    .eq('word', cacheKey)
    .maybeSingle();

  const cachedEntries = parseCachedEntries(cached?.tdk_meaning);
  if (cachedEntries) return cachedEntries;

  const response = await fetch(`https://sozluk.gov.tr/gts?ara=${encodeURIComponent(word.trim())}`, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'application/json, text/plain, */*',
      'Referer': 'https://sozluk.gov.tr/',
      'Connection': 'keep-alive',
    },
    signal: AbortSignal.timeout(timeout),
  });

  if (!response.ok) {
    throw new Error(`TDK Sunucu Hatası: ${response.status}`);
  }

  const entries = parseTdkResponse(await response.json(), word);
  if (entries && entries.length > 0) {
    const { error } = await supabase.from('word_cache').upsert({
      word: cacheKey,
      tdk_meaning: JSON.stringify(entries),
      updated_at: new Date().toISOString(),
    });
    if (error) {
      console.error('word_cache upsert failed:', error.message);
    }
  }
  return entries;
};
