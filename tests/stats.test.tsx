import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import StatsPanel from '../components/layout/StatsPanel';
import { rankLanguages } from '../lib/stats';
import { databaseDown, mockNetwork } from './helpers/network';

const origin = { 'Farsça': [[1500, 900], [null, 100]], 'Bilinmiyor': [[null, 300]], 'Sümerce': [[1900, 1]], 'Arapça': [[1500, 2000]] } satisfies Parameters<typeof rankLanguages>[0];

it('ranks languages and keeps rare and unknown ones for the end', () => {
  expect(rankLanguages(origin)).toEqual([
    { label: 'Arapça', value: 2000 },
    { label: 'Farsça', value: 1000 },
    { label: 'Diğer', value: 1 },
    { label: 'Bilinmiyor', value: 300 },
  ]);
});

it('counts the words of today and tries again after a failure', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mockNetwork(databaseDown);
  const { rerender } = render(<StatsPanel isOpen onClose={() => {}} />);
  expect(await screen.findByText(/İstatistikler yüklenemedi/)).toBeTruthy();

  const calls = mockNetwork(() => ({ origin, immediate: {} }));
  rerender(<StatsPanel isOpen={false} onClose={() => {}} />);
  rerender(<StatsPanel isOpen onClose={() => {}} />);
  expect(await screen.findByText('3.301 kelime')).toBeTruthy();
  expect(screen.getByText('Arapça')).toBeTruthy();
  expect(calls.map(({ url }) => url.pathname)).toEqual(['/api/wordCounts']);
});
