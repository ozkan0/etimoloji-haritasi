import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DailyGame from '../components/features/game/DailyGame';
import { DailyGame as Game, formatDay, secondsUntilTomorrow, todayInTurkey } from '../lib/dailyGame';
import { databaseDown, mockNetwork } from './helpers/network';

const ANSWERS = ['Arapça', 'Farsça', 'Fransızca', 'İtalyanca', 'Yunanca'];
const gameOf = (date: string): Game => ({
  date,
  questions: ANSWERS.map((answer, i) => ({
    id: i,
    word: `kelime${i + 1}`,
    hint: `anlam${i + 1}`,
    options: ['Rusça', ...ANSWERS],
    answer,
    journey: ['Eski Yunanca', answer, 'Türkçe'],
  })),
});

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

const openGame = () => {
  const onShowWord = vi.fn();
  const { unmount } = render(<DailyGame onClose={() => {}} onShowWord={onShowWord} />);
  return { onShowWord, close: unmount };
};

// opens the game on that day and answers every question
const play = async (date: string, answers = ANSWERS) => {
  vi.setSystemTime(new Date(`${date}T12:00:00Z`));
  const game = openGame();
  for (const answer of answers) {
    await screen.findByText('Türkçeye hangi dilden geçti?');
    await click(answer);
    await userEvent.click(screen.getByRole('button', { name: /Sıradaki kelime|Sonucu gör/ }));
  }
  return game;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-23T12:00:00Z') });
  mockNetwork(() => gameOf(todayInTurkey()));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('a question', () => {
  it('keeps the way of the word secret until it is answered', async () => {
    const { onShowWord } = openGame();
    expect(await screen.findByRole('heading', { name: 'kelime1' })).toBeTruthy();
    expect(screen.queryByText('Eski Yunanca')).toBeNull();

    await click('Rusça');
    expect(screen.getByText('Doğru cevap Arapça')).toBeTruthy();
    expect(screen.getByText('Eski Yunanca')).toBeTruthy();

    await click('Haritada göster');
    expect(onShowWord).toHaveBeenCalledExactlyOnceWith(0);
  });

  it('can be answered only once', async () => {
    openGame();
    await screen.findByText('Türkçeye hangi dilden geçti?');
    await click('Rusça');
    await click('Arapça');
    expect(screen.getByText('Doğru cevap Arapça')).toBeTruthy();
  });
});

describe('a game', () => {
  it('goes on where the visitor stopped, without loading again', async () => {
    const calls = mockNetwork(() => gameOf(todayInTurkey()));
    const { close } = openGame();
    await screen.findByText('kelime1');
    await click('Arapça');
    close();

    openGame();
    expect(screen.getByText('kelime2')).toBeTruthy();
    expect(calls).toHaveLength(1);
  });

  it('is replaced when the day is over', async () => {
    (await play('2026-12-23', ['Arapça'])).close();
    vi.setSystemTime(new Date('2026-12-23T21:00:00Z'));
    openGame();
    expect(await screen.findByText('24 Aralık')).toBeTruthy();
    expect(screen.getByText('kelime1')).toBeTruthy();
  });

  it('counts the days that were finished in a row', async () => {
    (await play('2026-12-23')).close();
    (await play('2026-12-24')).close();
    const third = await play('2026-12-25');
    expect(screen.getByText('3 gündür üst üste oynuyorsun')).toBeTruthy();
    third.close();

    await play('2026-12-27');
    expect(screen.getByText('5 kelimeden hepsini bildin')).toBeTruthy();
    expect(screen.queryByText(/üst üste/)).toBeNull();
  });

  it('shares the result without giving the answers away', async () => {
    // jsdom has no clipboard
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    await play('2026-12-23', ['Arapça', 'Rusça', 'Fransızca', 'İtalyanca', 'Rusça']);
    expect(screen.getByText("5 kelimeden 3'ünü bildin")).toBeTruthy();
    await click('Sonucu paylaş');
    expect(await screen.findByText('Sonuç kopyalandı')).toBeTruthy();
    expect(writeText).toHaveBeenCalledExactlyOnceWith('Etimoloji Haritası, 23 Aralık\n🟩🟥🟩🟩🟥\nhttp://localhost:3000/?oyun');
  });

  it('can be loaded again after a failure', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockNetwork(databaseDown);
    openGame();
    const retry = await screen.findByRole('button', { name: 'Tekrar dene' });
    mockNetwork(() => gameOf(todayInTurkey()));
    await userEvent.click(retry);
    expect(await screen.findByText('kelime1')).toBeTruthy();
  });

  it('starts from the beginning when the saved one is broken', async () => {
    window.localStorage.setItem('etim_daily_game', '{"answers":');
    openGame();
    expect(await screen.findByText('kelime1')).toBeTruthy();
  });
});

describe('the day', () => {
  it('begins at midnight in turkey', () => {
    expect(todayInTurkey(Date.parse('2026-12-31T20:59:59Z'))).toBe('2026-12-31');
    expect(todayInTurkey(Date.parse('2026-12-31T21:00:00Z'))).toBe('2027-01-01');
    expect(secondsUntilTomorrow(Date.parse('2026-12-31T20:59:59Z'))).toBe(1);
    expect(secondsUntilTomorrow(Date.parse('2026-12-31T21:00:00Z'))).toBe(86400);
  });

  it('has a turkish name', () => {
    expect(formatDay('2027-01-01')).toBe('1 Ocak');
  });
});
