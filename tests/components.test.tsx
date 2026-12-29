import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NewsTicker from '../components/features/news/NewsTicker';
import LoadingScreen from '../components/ui/LoadingScreen';
import SubmissionModal from '../components/ui/SubmissionModal';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { mockNetwork } from './helpers/network';

describe('NewsTicker', () => {
  const items = ['birinci', 'ikinci', 'üçüncü'].map((text, id) => ({ id, text }));
  // jsdom has no AnimationEvent, which makes react listen for the old webkit name
  const finishRound = (text: string) => fireEvent(screen.getByText(text), new Event('webkitAnimationIteration', { bubbles: true }));

  it('measures the first headline when it arrives after the page', () => {
    const { rerender } = render(<NewsTicker newsItems={[]} />);
    rerender(<NewsTicker newsItems={items} />);
    expect(screen.getByText('birinci').style.getPropertyValue('--ticker-start')).toBe('0px');
  });

  it('moves on after every round and survives a shorter list', () => {
    const { rerender } = render(<NewsTicker newsItems={items} />);
    finishRound('birinci');
    finishRound('ikinci');
    expect(screen.getByText('üçüncü')).toBeTruthy();
    rerender(<NewsTicker newsItems={items.slice(0, 1)} />);
    expect(screen.getByText('birinci')).toBeTruthy();
  });
});

describe('LoadingScreen', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('comes back when the visitor retries', () => {
    vi.useFakeTimers();
    const { rerender } = render(<LoadingScreen isLoading />);
    rerender(<LoadingScreen isLoading={false} />);
    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByText('Veriler hazırlanıyor...')).toBeNull();
    rerender(<LoadingScreen isLoading />);
    expect(screen.getByText('Veriler hazırlanıyor...')).toBeTruthy();
  });
});

describe('useEscapeKey', () => {
  const Layer = ({ isOpen, onEscape }: { isOpen: boolean; onEscape: () => void }) => {
    useEscapeKey(isOpen, onEscape);
    return null;
  };

  it('closes one thing at a time, starting with the one that was opened last', async () => {
    const closed: string[] = [];
    // the panel comes later in the page, but the menu was opened after it
    const layers = (open: string[]) => ['menu', 'panel'].map((name) => <Layer key={name} isOpen={open.includes(name)} onEscape={() => closed.push(name)} />);
    const { rerender } = render(layers(['panel']));
    rerender(layers(['menu', 'panel']));
    await userEvent.keyboard('{Escape}');
    expect(closed).toEqual(['menu']);

    rerender(layers(['panel']));
    await userEvent.keyboard('{Escape}');
    rerender(layers([]));
    await userEvent.keyboard('{Escape}');
    expect(closed).toEqual(['menu', 'panel']);
  });
});

describe('SubmissionModal', () => {
  it('passes on what the server says', async () => {
    mockNetwork(() => Response.json({ error: 'Çok fazla bildirim gönderdiniz.' }, { status: 429 }));
    const onSuccess = vi.fn();
    render(<SubmissionModal isOpen type="report" wordName="kitap" wordId={1} onClose={() => {}} onSuccess={onSuccess} />);
    await userEvent.selectOptions(screen.getByRole('combobox'), 'typo');
    await userEvent.click(screen.getByRole('button', { name: /gönder/i }));
    expect(await screen.findByText('Çok fazla bildirim gönderdiniz.')).toBeTruthy();
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
