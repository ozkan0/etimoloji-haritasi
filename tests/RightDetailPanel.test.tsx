import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import RightDetailPanel from '../components/layout/RightDetailPanel';
import languages from '../data/languages.json';
import type { TdkEntry } from '../lib/api';
import { ALL_LANGUAGES, ALL_PERIODS } from '../lib/constants';
import { buildLanguageIndex } from '../lib/mapWords';
import type { Language, Word } from '../types/types';
import { mockNetwork } from './helpers/network';
import { deferred, makeWord } from './helpers/words';

const index = buildLanguageIndex(languages as unknown as Language[]);

const panel = (word: Word, props: Partial<React.ComponentProps<typeof RightDetailPanel>> = {}) => (
  <RightDetailPanel
    word={word}
    languageIndex={index}
    journeyLanguages={null}
    onShowJourney={() => {}}
    onClose={() => {}}
    isOpen
    onFilterToggle={() => {}}
    filters={{ language: ALL_LANGUAGES, period: ALL_PERIODS, mode: 'origin' }}
    {...props}
  />
);

const kitap = makeWord('kitap');
const kalem = makeWord('kalem');

const entry = (word: string, origin: string, text: string): TdkEntry => ({ word, origin, meanings: [{ type: 'isim', text }] });

describe('meanings', () => {
  it('keeps words that are merely spelled the same apart from the opened one', async () => {
    const kur = makeWord('kur', { originLanguage: 'Fransızca', etymology_text: 'Fransızca cours "akım, döviz fiyatı" sözcüğünden alıntıdır.' });
    mockNetwork(() => ({ entries: [entry('kur', 'Fransızca cour', 'Gönlünü kazanmaya çalışma'), entry('kur', 'Fransızca cours', 'Yabancı paraların değeri')] }));
    render(panel(kur));
    const own = await screen.findByText('Yabancı paraların değeri');
    const heading = screen.getByText('Aynı yazılan diğer kelime');
    const other = screen.getByText('Gönlünü kazanmaya çalışma');
    expect(own.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(heading.compareDocumentPosition(other)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('tells a word that tdk does not know from a dictionary that cannot be reached', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mockNetwork(({ url }) =>
      url.searchParams.get('word') === 'kitap' ? Response.json({ entries: [] }, { status: 404 }) : Response.json({ error: 'x' }, { status: 500 })
    );
    const { rerender } = render(panel(kitap));
    expect(await screen.findByText('TDK sözlüğünde kayıt bulunamadı.')).toBeTruthy();
    rerender(panel(kalem));
    expect(await screen.findByText('TDK sözlüğüne ulaşılamadı.')).toBeTruthy();
  });
});

describe('etymology', () => {
  beforeEach(() => {
    mockNetwork(() => ({ entries: [] }));
  });

  it('only talks about certainty when the text has doubts', () => {
    const { rerender } = render(panel(makeWord('kitap', { isControversial: false })));
    expect(screen.queryByText('Kesinlik:')).toBeNull();
    rerender(panel(makeWord('abaza', { isControversial: false, etymology_text: 'Arapçadan alıntı olabilir; ancak bu kesin değildir.' })));
    expect(screen.getByText('Kesin değil')).toBeTruthy();
  });

  it('puts every old source on its own line', () => {
    render(panel(makeWord('efendi', { source: '"bey" [ Garib-name (1330) ]"okuryazar" [ (1500 yılından önce) ]' })));
    expect(screen.getByText('En Eski Kaynaklar:')).toBeTruthy();
    expect(screen.getByText('“bey” [ Garib-name (1330) ]')).toBeTruthy();
    expect(screen.getByText('“okuryazar” [ (1500 yılından önce) ]')).toBeTruthy();
  });
});

describe('journey', () => {
  beforeEach(() => {
    mockNetwork(() => ({ entries: [entry('teori', 'Fransızca théorie', 'kuram')] }));
  });

  it('is listed under the word and leads to the map', async () => {
    const onShowJourney = vi.fn();
    render(panel(makeWord('teori'), { journeyLanguages: ['Eski Yunanca', 'Fransızca', 'Türkçe'], onShowJourney }));
    await userEvent.click(screen.getByRole('button', { name: 'Yolculuğu haritada göster: Eski Yunanca, Fransızca, Türkçe' }));
    expect(onShowJourney).toHaveBeenCalledOnce();
  });

  it('is left out when the word has none', () => {
    render(panel(makeWord('ev')));
    expect(screen.queryByTitle('Yolculuğu haritada göster')).toBeNull();
  });
});

describe('ai analysis', () => {
  let analysis: ReturnType<typeof deferred<unknown>>;

  beforeEach(() => {
    analysis = deferred();
    mockNetwork(({ url }) => (url.pathname === '/api/get-ai-details' ? analysis.promise : { entries: [entry('kitap', 'Arapça kitāb', 'anlam')] }));
  });

  const start = () => userEvent.click(screen.getByRole('button', { name: 'Detaylı Köken Analizi' }));

  it('shows the answer', async () => {
    render(panel(kitap));
    await start();
    expect(screen.getByText('Analiz ediliyor...')).toBeTruthy();
    analysis.resolve({ details: 'Arapça kitāb sözcüğünden gelir.' });
    expect(await screen.findByText('Arapça kitāb sözcüğünden gelir.')).toBeTruthy();
  });

  it('never shows the answer for one word under another', async () => {
    const { rerender } = render(panel(kitap));
    await start();
    rerender(panel(kalem));
    analysis.resolve({ details: 'Arapça kitāb sözcüğünden gelir.' });
    await expect(screen.findByText('Arapça kitāb sözcüğünden gelir.', {}, { timeout: 50 })).rejects.toThrow();
    expect(screen.queryByText('Analiz ediliyor...')).toBeNull();
  });

  it('passes on what the server says', async () => {
    render(panel(kitap));
    await start();
    analysis.resolve(Response.json({ error: 'Çok fazla istek gönderdiniz.' }, { status: 429 }));
    expect(await screen.findByText('Çok fazla istek gönderdiniz.')).toBeTruthy();
  });

  it('explains a lost connection in turkish', async () => {
    render(panel(kitap));
    await start();
    analysis.reject(new TypeError('Failed to fetch'));
    expect(await screen.findByText('Bağlantı hatası. Lütfen tekrar deneyin.')).toBeTruthy();
  });
});

describe('pronunciation', () => {
  const isSpeaking = () => screen.getByTitle('Sesli Dinle').getAttribute('aria-pressed') === 'true';
  let speaking: SpeechSynthesisUtterance | null;

  beforeEach(() => {
    mockNetwork(() => ({ entries: [entry('kitap', 'Arapça kitāb', 'anlam')] }));
    speaking = null;
    vi.stubGlobal('SpeechSynthesisUtterance', class {});
    // like browsers do, a cancelled utterance ends with an error event
    vi.stubGlobal('speechSynthesis', {
      speak: (utterance: SpeechSynthesisUtterance) => {
        speaking = utterance;
        utterance.onstart?.({} as SpeechSynthesisEvent);
      },
      cancel: () => {
        const cancelled = speaking;
        speaking = null;
        cancelled?.onerror?.({} as SpeechSynthesisErrorEvent);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('does not leave the button active when another word is opened', async () => {
    const { rerender } = render(panel(kitap));
    await userEvent.click(screen.getByTitle('Sesli Dinle'));
    expect(isSpeaking()).toBe(true);
    rerender(panel(kalem));
    expect(isSpeaking()).toBe(false);
  });

  it('restarts when it is pressed again', async () => {
    render(panel(kitap));
    await userEvent.dblClick(screen.getByTitle('Sesli Dinle'));
    expect(isSpeaking()).toBe(true);
    act(() => speaking?.onend?.({} as SpeechSynthesisEvent));
    expect(isSpeaking()).toBe(false);
  });
});
