import { supabase } from '../lib/supabaseClient';
import { ALL_LANGUAGES, normalizePeriodLabel, PERIOD_NAMES } from '../lib/constants';
import { OTTOMAN_END, OTTOMAN_START, periodOf } from '../lib/periods';
import { LanguageMode, Word, WordList } from '../types/types';
import { cleanText } from '../utils/cleanText';
import { escapeLike } from '../utils/escapeLike';
import { searchPattern } from '../utils/searchPattern';

interface WordsDbRow {
    id: number;
    word: string;
    originLanguage: string;
    ultimateOriginLanguage?: string | null;
    immediateLanguage?: string | null;
    immediateSourceLanguage?: string | null;
    etymology?: string | null;
    etymology_text?: string | null;
    period?: string | null;
    oldestDate?: string | number | null;
    oldest_dateSortable?: number | null;
    date?: string | number | null;
    oldest_date?: string | null;
    oldestSource?: string | null;
    source_book?: string | null;
    source_name?: string | null;
    source_datePublished?: string | null;
    source_date?: string | null;
    source_isLinguistic?: string | boolean | null;
    source_isQuote?: string | boolean | null;
    oldest_excerpt?: string | null;
    oldest_quote?: string | null;
    history_language_name?: string | null;
    history_language_description?: string | null;
    history_language_description2?: string | null;
    oldestHistory?: {
        dateSortable?: number;
        source?: {
            book?: string | null;
            name?: string | null;
            datePublished?: string | null;
            date?: string | number | null;
            isLinguistic?: boolean;
            isQuote?: boolean;
        };
        date?: string | number | null;
        excerpt?: string | null;
        quote?: string | null;
        language?: {
            name: string;
            description?: string | null;
            description2?: string | null;
        } | null;
    };
    source?: string | null;
    formula?: string | null;
    originSourceType?: string | null;
    isControversial?: boolean | string | null;
    extraInfo?: string | null;
}

function processWordRecord(w: WordsDbRow): Word {
    let rawDateSortable: number | undefined = (w.oldest_dateSortable !== null && w.oldest_dateSortable !== undefined) 
        ? w.oldest_dateSortable 
        : (typeof w.oldestDate === 'number' ? w.oldestDate : undefined);
    
    if (rawDateSortable === undefined && w.oldestHistory?.dateSortable) {
        rawDateSortable = w.oldestHistory.dateSortable;
    }

    const parseYear = (val: string | number | undefined | null): number | undefined => {
        if (val === undefined || val === null) return undefined;
        if (typeof val === 'number') return val;
        const match = val.match(/\d{3,4}/);
        return match ? parseInt(match[0], 10) : undefined;
    };

    if (rawDateSortable === undefined) {
        rawDateSortable = parseYear(w.oldestDate) ?? parseYear(w.date);
    }

    const calculatedPeriod = normalizePeriodLabel(w.period || periodOf(rawDateSortable));

    let oldestHistoryObj = w.oldestHistory;
    if (!oldestHistoryObj && (w.oldest_dateSortable != null || w.oldestDate != null)) {
        oldestHistoryObj = {
            dateSortable: rawDateSortable,
            source: {
                book: w.oldestSource || w.source_book || null,
                name: w.source_name || null,
                datePublished: w.source_datePublished || null,
                date: w.oldestDate || w.source_date || null,
                isLinguistic: w.source_isLinguistic === 'true' || w.source_isLinguistic === true,
                isQuote: w.source_isQuote === 'true' || w.source_isQuote === true
            },
            date: w.oldestDate || w.oldest_date || null,
            excerpt: w.oldestSource || w.oldest_excerpt || null,
            quote: w.oldest_quote || null,
            language: w.history_language_name ? {
                name: w.history_language_name,
                description: w.history_language_description,
                description2: w.history_language_description2
            } : null
        };
    }

    const etymology = w.etymology || w.etymology_text;

    return {
        id: w.id,
        word: w.word,
        originLanguage: w.originLanguage || w.ultimateOriginLanguage || 'Bilinmiyor',
        immediateSourceLanguage: w.immediateLanguage || w.immediateSourceLanguage || undefined,
        ultimateOriginLanguage: w.ultimateOriginLanguage || undefined,
        // undefined means not loaded yet, lists leave the text out
        etymology_text: etymology ? cleanText(etymology) : 'etymology' in w ? '' : undefined,
        period: calculatedPeriod,
        source: w.oldestSource || w.source_book || w.oldestHistory?.source?.book || w.source || 'TDK',
        date: rawDateSortable || w.oldestDate || w.oldest_date || w.date || undefined,
        oldestHistory: oldestHistoryObj || undefined,
        formula: w.formula ? cleanText(w.formula) : undefined,
        originSourceType: w.originSourceType || undefined,
        isControversial: w.isControversial ?? undefined,
        extraInfo: w.extraInfo ? cleanText(w.extraInfo) : undefined
    };
}

const LIST_COLUMNS = 'id, word, originLanguage, immediateLanguage, oldestDate, oldestSource';

// postgrest caps responses at 1000 rows
const PAGE_SIZE = 1000;

const SEARCH_PAGE_SIZE = 200;

export const wordService = {
    getWordCount: async (): Promise<number> => {
        const { count, error } = await supabase
            .from('words_db')
            .select('*', { count: 'exact', head: true });

        if (error || !count) {
            console.error(`Supabase error in getWordCount: ${error?.message}`);
            return 0;
        }
        return count;
    },

    fetchShuffledWords: async (seed: string, offset: number, n: number): Promise<Word[]> => {
        // bigger requests go out as parallel sub-pages
        const chunks: { off: number; size: number }[] = [];
        for (let i = 0; i < n; i += PAGE_SIZE) {
            chunks.push({ off: offset + i, size: Math.min(PAGE_SIZE, n - i) });
        }

        const results = await Promise.all(
            chunks.map((c) =>
                supabase
                    .rpc('get_shuffled_words', { seed, page_offset: c.off, n: c.size })
                    .select(LIST_COLUMNS)
            )
        );

        const rows: WordsDbRow[] = [];
        for (const r of results) {
            if (r.error) throw new Error(`Supabase error in fetchShuffledWords: ${r.error.message}`);
            rows.push(...((r.data || []) as WordsDbRow[]));
        }
        return rows.map((w) => processWordRecord(w));
    },

    // reads the word column itself: word_search and the search_words_ranked function on top of it
    // only find words whose word_search was filled in, and an import can leave that column empty
    searchWords: async (query: string): Promise<WordList> => {
        const pattern = searchPattern(query);
        if (!pattern) return { words: [], total: 0 };

        const matching = (regex: string) =>
            supabase.from('words_db').select(LIST_COLUMNS, { count: 'exact' }).filter('word', 'imatch', regex);

        // words that start with the query are listed before those that contain it
        const results = await Promise.all(
            [matching(`^${pattern}`), matching(pattern).not('word', 'imatch', `^${pattern}`)].map((list) =>
                list.order('word').order('id').limit(SEARCH_PAGE_SIZE)
            )
        );

        const words: Word[] = [];
        let total = 0;
        for (const { data, count, error } of results) {
            if (error) throw new Error(`Supabase error in searchWords: ${error.message}`);
            words.push(...(data || []).map((w) => processWordRecord(w as WordsDbRow)));
            total += count ?? 0;
        }
        return { words, total };
    },

    fetchWordById: async (id: number | string): Promise<Word | null> => {
        const { data: rawData, error } = await supabase
            .from('words_db')
            .select('*')
            .eq('id', id)
            .maybeSingle();

        if (error) {
            console.error(`Supabase error in fetchWordById: ${error.message}`);
            return null;
        }

        return rawData ? processWordRecord(rawData as WordsDbRow) : null;
    },

    // null means there is no such word, a failed request throws
    fetchWordByExact: async (word: string): Promise<Word | null> => {
        const trimmedWord = word?.trim();
        if (!trimmedWord) return null;

        const { data: rawData, error } = await supabase
            .from('words_db')
            .select('*')
            .ilike('word', escapeLike(trimmedWord))
            .limit(1)
            .maybeSingle();

        if (error) throw new Error(`Supabase error in fetchWordByExact: ${error.message}`);

        return rawData ? processWordRecord(rawData as WordsDbRow) : null;
    },

    // one page of the matching words, starting after the ones that are already loaded
    fetchFilteredWords: async (language: string, period: string, languageMode: LanguageMode, offset = 0): Promise<WordList> => {
        let query = supabase.from('words_db').select(LIST_COLUMNS, { count: 'exact' });

        if (language !== ALL_LANGUAGES) {
            query = query.eq(languageMode === 'immediate' ? 'immediateLanguage' : 'originLanguage', language);
        }

        // the table has no period column, so this follows periodOf
        const wantedPeriod = normalizePeriodLabel(period);
        if (wantedPeriod === PERIOD_NAMES.OSMANLI_ONCESI) query = query.lt('oldestDate', OTTOMAN_START);
        if (wantedPeriod === PERIOD_NAMES.OSMANLI) query = query.gte('oldestDate', OTTOMAN_START).lte('oldestDate', OTTOMAN_END);
        if (wantedPeriod === PERIOD_NAMES.CUMHURIYET) query = query.or(`oldestDate.gt.${OTTOMAN_END},oldestDate.is.null`);

        const { data, count, error } = await query.order('id', { ascending: true }).range(offset, offset + PAGE_SIZE - 1);

        if (error) throw new Error(`Supabase error in fetchFilteredWords: ${error.message}`);

        return { words: (data || []).map((w) => processWordRecord(w as WordsDbRow)), total: count ?? 0 };
    },

    fetchDailyWord: async (): Promise<Word | null> => {
        const { data: rawData, error } = await supabase
            .rpc('get_daily_word')
            .maybeSingle();

        if (error) {
            console.error(`Supabase error in fetchDailyWord: ${error.message}`);
            return null;
        }

        return rawData ? processWordRecord(rawData as WordsDbRow) : null;
    },

    fetchNewsItems: async (): Promise<{ id: number, text: string }[]> => {
        const { data: newsData, error } = await supabase.from('news').select('id, text');
        if (error) {
            console.error(`Supabase error in fetchNewsItems: ${error.message}`);
            return [];
        }
        return newsData || [];
    }
};
