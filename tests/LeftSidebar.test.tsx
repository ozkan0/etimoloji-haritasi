import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LeftSidebar from '../components/layout/LeftSidebar';
import { ALL_LANGUAGES, ALL_PERIODS } from '../lib/constants';
import { wordService } from '../services/wordService';
import type { Word, WordList } from '../types/types';
import { mockNetwork } from './helpers/network';
import { deferred, makeWord } from './helpers/words';

const filters = { language: ALL_LANGUAGES, period: ALL_PERIODS, mode: 'origin' as const };
const manyWords = (count: number) => Array.from({ length: count }, (_, i) => makeWord(`kelime${i + 1}`));
const listOf = (...words: Word[]): WordList => ({ words, total: words.length });

const renderSidebar = () => {
  const onFiltersChange = vi.fn();
  render(
    <LeftSidebar
      allWords={[makeWord('örnek')]}
      onWordSelect={() => {}}
      onHomeClick={() => {}}
      isVisible
      filters={filters}
      onFiltersChange={onFiltersChange}
    />
  );
  return { onFiltersChange };
};

const search = async (text: string) => {
  const box = screen.getByPlaceholderText('Kelime Ara...');
  await userEvent.clear(box);
  await userEvent.type(box, `${text}{Enter}`);
};
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  mockNetwork(() => ({ origins: ['Arapça', 'Farsça'], immediates: ['Fransızca'] }));
});

describe('search', () => {
  it('lists the results', async () => {
    const searchWords = vi.spyOn(wordService, 'searchWords').mockResolvedValue({ words: [makeWord('kitap')], total: 1234 });
    renderSidebar();
    await search('kitap');
    expect(await screen.findByText('kitap')).toBeTruthy();
    expect(screen.getByText('1.234 kelime bulundu')).toBeTruthy();
    expect(screen.queryByText('örnek')).toBeNull();
    expect(searchWords).toHaveBeenCalledExactlyOnceWith('kitap');
  });

  it('goes back to the list when it is cleared before the answer arrives', async () => {
    const answer = deferred<WordList>();
    vi.spyOn(wordService, 'searchWords').mockReturnValue(answer.promise);
    renderSidebar();
    await search('kitap');
    expect(screen.getByText('Aranıyor...')).toBeTruthy();

    await click('Aramayı temizle');
    expect(screen.getByText('örnek')).toBeTruthy();

    answer.resolve(listOf(makeWord('kitap')));
    await expect(screen.findByText('kitap', {}, { timeout: 50 })).rejects.toThrow();
  });

  it('ignores the late answer of an earlier search', async () => {
    const answers = [deferred<WordList>(), deferred<WordList>()];
    vi.spyOn(wordService, 'searchWords').mockReturnValueOnce(answers[0].promise).mockReturnValueOnce(answers[1].promise);
    renderSidebar();
    await search('kar');
    await search('kitap');

    answers[1].resolve(listOf(makeWord('kitap')));
    expect(await screen.findByText('kitap')).toBeTruthy();
    answers[0].resolve(listOf(makeWord('kar')));
    await expect(screen.findByText('kar', {}, { timeout: 50 })).rejects.toThrow();
  });

  it('says so when it fails, and can be repeated', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(wordService, 'searchWords').mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce(listOf(makeWord('kitap')));
    renderSidebar();
    await search('kitap');
    expect((await screen.findByRole('alert')).textContent).toContain('Kelimeler getirilemedi');
    expect(screen.queryByText('Sonuç bulunamadı.')).toBeNull();

    await click('Ara');
    expect(await screen.findByText('kitap')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('filtered list', () => {
  it('starts at the first page again after a reset', async () => {
    vi.spyOn(wordService, 'fetchFilteredWords').mockResolvedValue(listOf(...manyWords(45)));
    const { onFiltersChange } = renderSidebar();
    await click('Listeye Getir');
    await screen.findByText('Sayfa 1 / 3');
    await click('Sonraki');
    await click('Sonraki');
    expect(screen.getByText('Sayfa 3 / 3')).toBeTruthy();
    expect(screen.getByText('kelime45')).toBeTruthy();

    await click('Sıfırla');
    expect(screen.getByText('Sayfa 1 / 1')).toBeTruthy();
    expect(screen.getByText('örnek')).toBeTruthy();
    expect(onFiltersChange).toHaveBeenCalledWith(filters);
  });

  it('loads more words when the visitor gets to the end of the loaded ones', async () => {
    const words = manyWords(45);
    const fetchPage = vi.spyOn(wordService, 'fetchFilteredWords').mockImplementation(async (_language, _period, _mode, offset = 0) => ({
      words: words.slice(offset, offset + 30),
      total: words.length,
    }));
    renderSidebar();
    await click('Listeye Getir');
    await screen.findByText('Sayfa 1 / 3');
    await click('Sonraki');
    expect(await screen.findByText('Sayfa 2 / 3')).toBeTruthy();
    expect(screen.getByText('kelime40')).toBeTruthy();
    await click('Sonraki');
    expect(screen.getByText('kelime45')).toBeTruthy();
    expect(fetchPage.mock.calls.map(([, , , offset]) => offset)).toEqual([0, 30]);
  });

  it('reports filter changes', async () => {
    const { onFiltersChange } = renderSidebar();
    await click('Osmanlı');
    expect(onFiltersChange).toHaveBeenLastCalledWith({ ...filters, period: 'Osmanlı' });
    await click('Geçiş Dili');
    expect(onFiltersChange).toHaveBeenLastCalledWith({ ...filters, mode: 'immediate' });
  });
});
