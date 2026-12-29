import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../context/ThemeContext';
import languages from '../data/languages.json';
import { todayInTurkey } from '../lib/dailyGame';
import Home from '../pages/index';
import { wordService } from '../services/wordService';
import type { JourneyStop } from '../lib/journey';
import type { Language, Word, WordOnMap } from '../types/types';
import { mockNetwork } from './helpers/network';
import { currentQuery, visit } from './helpers/router';
import { deferred, makeWord } from './helpers/words';

vi.mock('next/router', () => import('./helpers/router'));

interface MapProps {
  wordsOnMap: WordOnMap[];
  journeyStops: JourneyStop[] | null;
  showRegions: boolean;
  onMarkerClick: (word: WordOnMap) => void;
}

// leaflet needs a real browser, the page only cares about what it hands over
vi.mock('../components/map/Map', () => ({
  default: ({ wordsOnMap, journeyStops, showRegions, onMarkerClick }: MapProps) => (
    <div role="region" aria-label="harita">
      {showRegions && <p>bölgeler</p>}
      {journeyStops && <p>yol: {journeyStops.flatMap((stop) => stop.languages).join(', ')}</p>}
      {wordsOnMap.map((word) => (
        <button key={word.id} onClick={() => onMarkerClick(word)}>
          {word.word}
        </button>
      ))}
    </div>
  ),
}));

const kitap = makeWord('kitap');
const televizyon = makeWord('televizyon', { originLanguage: 'Fransızca', period: 'Cumhuriyet', date: 1936 });

const openPage = (query: Record<string, string> = {}) => {
  visit(query);
  render(
    <ThemeProvider>
      <Home allLanguages={languages as unknown as Language[]} />
    </ThemeProvider>
  );
};

const map = () => screen.findByRole('region', { name: 'harita' });
const wordsOnMap = async () => within(await map()).queryAllByRole('button').map((button) => button.textContent);
const openFromMap = async (word: string) => userEvent.click(await within(await map()).findByRole('button', { name: word }));
const openedWord = () => document.querySelector('.right-panel-modern h1')?.textContent;
const periodButton = (name: string) => screen.getByRole('button', { name });
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

beforeEach(() => {
  mockNetwork(({ url }) =>
    url.pathname === '/api/languages' ? { origins: ['Arapça', 'Fransızca'], immediates: [] } : { entries: [] }
  );
  vi.spyOn(wordService, 'fetchShuffledWords').mockResolvedValue([kitap, televizyon]);
  vi.spyOn(wordService, 'fetchNewsItems').mockResolvedValue([]);
  vi.spyOn(wordService, 'fetchDailyWord').mockResolvedValue(null);
  vi.spyOn(wordService, 'getWordCount').mockResolvedValue(2);
});

describe('shared links', () => {
  it('open their word and take its exact spelling into the address', async () => {
    const lookup = vi.spyOn(wordService, 'fetchWordByExact').mockResolvedValue(kitap);
    openPage({ word: 'KİTAP' });
    await waitFor(() => expect(openedWord()).toBe('kitap'));
    await waitFor(() => expect(currentQuery()).toEqual({ word: 'kitap' }));
    await settle();
    expect(lookup).toHaveBeenCalledExactlyOnceWith('KİTAP');
  });

  it('are looked up only once when the word does not exist', async () => {
    const lookup = vi.spyOn(wordService, 'fetchWordByExact').mockResolvedValue(null);
    openPage({ word: 'yokböylebirkelime' });
    expect(await screen.findByText('“yokböylebirkelime” sözlüğümüzde bulunamadı.')).toBeTruthy();
    await openFromMap('kitap');
    await settle();
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(openedWord()).toBe('kitap');
  });

  it('do not replace a word the visitor opened while they were loading', async () => {
    const answer = deferred<Word | null>();
    vi.spyOn(wordService, 'fetchWordByExact').mockReturnValue(answer.promise);
    openPage({ word: 'kitap' });
    await openFromMap('televizyon');
    answer.resolve(kitap);
    await settle();
    expect(openedWord()).toBe('televizyon');
    expect(currentQuery()).toEqual({ word: 'televizyon' });
  });
});

it('closes the word for good when going home', async () => {
  vi.spyOn(wordService, 'fetchWordByExact').mockResolvedValue(kitap);
  openPage({ word: 'kitap' });
  await waitFor(() => expect(openedWord()).toBe('kitap'));
  await userEvent.click(screen.getByTitle('Ana sayfaya dön'));
  await settle();
  expect(openedWord()).toBeUndefined();
  expect(currentQuery()).toEqual({});
});

it('draws the way of a word as long as it is open', async () => {
  openPage();
  await openFromMap('televizyon');
  expect(await screen.findByText('yol: Fransızca, Türkçe')).toBeTruthy();
  await userEvent.keyboard('{Escape}');
  expect(openedWord()).toBeUndefined();
  expect(screen.queryByText(/^yol/)).toBeNull();
});

it('remembers that the region colours were switched off', async () => {
  openPage();
  await map();
  expect(screen.getByText('bölgeler')).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Ayarlar' }));
  await userEvent.click(screen.getByRole('switch', { name: 'Bölge renklerini aç/kapat' }));
  expect(screen.queryByText('bölgeler')).toBeNull();

  cleanup();
  openPage();
  await map();
  expect(screen.queryByText('bölgeler')).toBeNull();
});

describe('the daily game', () => {
  const question = { id: televizyon.id, word: 'televizyon', hint: 'alıcı', options: ['Arapça', 'Farsça', 'Fransızca', 'Rusça'], answer: 'Fransızca', journey: ['Fransızca', 'Türkçe'] };

  beforeEach(() => {
    mockNetwork(({ url }) => (url.pathname === '/api/dailyGame' ? { date: todayInTurkey(), questions: [question] } : { entries: [] }));
  });

  it('opens from a shared result, but not again after it was closed', async () => {
    openPage({ oyun: '' });
    expect(await screen.findByRole('dialog', { name: 'Günün oyunu' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Oyunu kapat' }));
    await settle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(currentQuery()).toEqual({});
  });

  it('shows the way of its words on the map', async () => {
    vi.spyOn(wordService, 'fetchWordById').mockResolvedValue(televizyon);
    openPage();
    await map();
    await userEvent.click(screen.getByRole('button', { name: 'Günün oyunu' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Fransızca' }));
    await userEvent.click(screen.getByRole('button', { name: 'Haritada göster' }));
    expect(await screen.findByText('yol: Fransızca, Türkçe')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(openedWord()).toBe('televizyon');
  });
});

describe('filters', () => {
  it('are switched on and off by the badges of a word', async () => {
    openPage();
    await openFromMap('kitap');
    await userEvent.click(screen.getByTitle('Girdiği Dönem'));
    expect(periodButton('Osmanlı').getAttribute('aria-pressed')).toBe('true');
    expect(await wordsOnMap()).toEqual(['kitap']);

    await userEvent.click(screen.getByTitle('Girdiği Dönem'));
    expect(periodButton('Osmanlı').getAttribute('aria-pressed')).toBe('false');
    expect(await wordsOnMap()).toEqual(['kitap', 'televizyon']);
  });

  it('leave the opened word on the map', async () => {
    openPage();
    await openFromMap('televizyon');
    await userEvent.click(periodButton('Osmanlı'));
    expect(await wordsOnMap()).toEqual(['kitap', 'televizyon']);
  });
});

it('offers a retry when the words cannot be loaded', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(wordService.fetchShuffledWords).mockRejectedValueOnce(new Error('down'));
  openPage();
  await userEvent.click(await screen.findByRole('button', { name: 'Tekrar Dene' }));
  await waitFor(async () => expect(await wordsOnMap()).toEqual(['kitap', 'televizyon']));
  expect(screen.queryByRole('button', { name: 'Tekrar Dene' })).toBeNull();
});

it('works when the browser blocks storage', async () => {
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('Access is denied', 'SecurityError');
  });
  openPage();
  await openFromMap('kitap');
  expect(openedWord()).toBe('kitap');
});
