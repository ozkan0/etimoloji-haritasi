import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useEtymologyData } from '../hooks/useEtymologyData';
import { wordService } from '../services/wordService';
import { makeWord } from './helpers/words';

const fetchShuffledWords = () => vi.mocked(wordService.fetchShuffledWords);

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(wordService, 'fetchShuffledWords').mockResolvedValue([makeWord('kitap')]);
  vi.spyOn(wordService, 'fetchNewsItems').mockResolvedValue([]);
  vi.spyOn(wordService, 'fetchDailyWord').mockResolvedValue(null);
  vi.spyOn(wordService, 'getWordCount').mockResolvedValue(5000);
});

const loadedHook = async () => {
  const { result } = renderHook(() => useEtymologyData());
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  return result;
};

it('loads the words', async () => {
  const result = await loadedHook();
  expect(result.current.error).toBeNull();
  expect(result.current.mapWords.map((word) => word.word)).toEqual(['kitap']);
});

it.each([
  ['the database fails', () => fetchShuffledWords().mockRejectedValueOnce(new Error('down'))],
  ['the table is empty', () => fetchShuffledWords().mockResolvedValueOnce([])],
])('reports an error when %s, and recovers on retry', async (_name, breakDatabase) => {
  breakDatabase();
  const result = await loadedHook();
  expect(result.current.error).toBeTruthy();

  await act(() => result.current.retry());
  expect(result.current.error).toBeNull();
  expect(result.current.mapWords).toHaveLength(1);
});

it('keeps the current words when a refresh fails', async () => {
  const result = await loadedHook();
  fetchShuffledWords().mockRejectedValueOnce(new Error('down'));

  await act(() => result.current.refreshMapWords());
  expect(result.current.mapWords.map((word) => word.word)).toEqual(['kitap']);
  expect(result.current.error).toBeNull();
  expect(result.current.isRefreshing).toBe(false);
});
