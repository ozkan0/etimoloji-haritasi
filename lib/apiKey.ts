import { readStorage, writeStorage } from './storage';

const STORAGE_KEY = 'geminiApiKey';

export const getGeminiKey = (): string => readStorage(STORAGE_KEY) ?? '';

export const setGeminiKey = (key: string): void => writeStorage(STORAGE_KEY, key.trim() || null);

export const hasGeminiKey = (): boolean => getGeminiKey().length > 0;
