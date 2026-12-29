import { useState, useEffect, useRef, useCallback } from 'react';
import { Word } from '../types/types';
import { wordService } from '../services/wordService';

const makeSeed = () => Math.random().toString(36).slice(2, 12);

const MAP_BUFFER_SIZE = 1500;

export const useEtymologyData = () => {
  const [sidebarWords, setSidebarWords] = useState<Word[]>([]);
  const [mapWords, setMapWords] = useState<Word[]>([]);
  const [dailyWord, setDailyWord] = useState<Word | null>(null);
  const [newsItems, setNewsItems] = useState<{ id: number, text: string }[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const seedRef = useRef(makeSeed());
  const cursorRef = useRef(0);
  const totalRef = useRef(0);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const newsPromise = wordService.fetchNewsItems();
      const dailyPromise = wordService.fetchDailyWord();
      const countPromise = wordService.getWordCount();

      seedRef.current = makeSeed();
      const mapW = await wordService.fetchShuffledWords(seedRef.current, 0, MAP_BUFFER_SIZE);
      if (mapW.length === 0) throw new Error('The word table returned no rows.');
      cursorRef.current = MAP_BUFFER_SIZE;
      setMapWords(mapW);
      setSidebarWords(mapW.slice(0, 20));
      setIsLoading(false);

      const [daily, news, count] = await Promise.allSettled([dailyPromise, newsPromise, countPromise]);
      if (daily.status === 'fulfilled') setDailyWord(daily.value);
      else console.error('Daily word fetch error:', daily.reason);
      if (news.status === 'fulfilled') setNewsItems(news.value);
      else console.error('News fetch error:', news.reason);
      if (count.status === 'fulfilled') totalRef.current = count.value;

    } catch (err) {
      console.error('Data fetch error:', err);
      setError(err instanceof Error ? err.message : 'Failed to fetch etymology data from the server.');
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const refreshMapWords = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const total = totalRef.current;
      let start = cursorRef.current;
      if (total > 0 && start >= total) {
        seedRef.current = makeSeed();
        start = 0;
      }
      const offset = total > 0 ? Math.min(start, Math.max(0, total - MAP_BUFFER_SIZE)) : start;

      let nextWords = await wordService.fetchShuffledWords(seedRef.current, offset, MAP_BUFFER_SIZE);
      if (nextWords.length === 0 && offset > 0) {
        seedRef.current = makeSeed();
        start = 0;
        nextWords = await wordService.fetchShuffledWords(seedRef.current, 0, MAP_BUFFER_SIZE);
      }
      cursorRef.current = start + MAP_BUFFER_SIZE;
      if (nextWords.length < MAP_BUFFER_SIZE && nextWords.length > 0) {
        totalRef.current = offset + nextWords.length;
      }

      if (nextWords.length > 0) {
        setMapWords(nextWords);
        setSidebarWords(nextWords.slice(0, 20));
      }
    } catch (err) {
      console.error('Map words refresh error:', err);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  return { sidebarWords, mapWords, dailyWord, newsItems, isLoading, isRefreshing, error, refreshMapWords, retry: fetchData };
};
