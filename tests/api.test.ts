import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TdkEntry } from '../lib/api';
import { GEMINI_MODEL } from '../lib/constants';
import getAiDetails from '../pages/api/get-ai-details';
import getTdkMeaning from '../pages/api/getTdkMeaning';
import languages from '../pages/api/languages';
import submitFeedback from '../pages/api/submitFeedback';
import track from '../pages/api/track';
import updateStats from '../pages/api/updateStats';
import wordCounts from '../pages/api/wordCounts';
import { createDatabase, type Row } from './helpers/database';
import { databaseDown, mockNetwork, type NetworkCall } from './helpers/network';
import { callRoute } from './helpers/route';

const isDatabase = ({ url }: NetworkCall) => url.host === 'database.test';

beforeEach(() => {
  // the routes log what went wrong, the tests only care about what they answer
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('getTdkMeaning', () => {
  const entry = (madde: string, anlam: string) => ({ madde, anlamlarListe: [{ anlam }] });
  const dictionary: Record<string, unknown> = {
    kar: [entry('kar', 'yağış'), entry('kâr', 'kazanç')],
    kâr: [entry('kar', 'yağış'), entry('kâr', 'kazanç')],
    kuş: [entry('kuş', 'hayvan')],
  };

  const setUp = () => {
    const database = createDatabase({ word_cache: [] });
    const calls = mockNetwork((call) =>
      isDatabase(call) ? database.answer(call) : dictionary[call.url.searchParams.get('ara')!] ?? { error: 'Sonuç bulunamadı' }
    );
    return { tdkCalls: () => calls.filter((call) => !isDatabase(call)) };
  };

  const lookUp = async (word: string) => {
    const { status, body } = await callRoute(getTdkMeaning, { query: { word } });
    return { status, meanings: (body as { entries: TdkEntry[] }).entries.map((found) => found.meanings[0].text) };
  };

  it('lists every word of that spelling, cached or not', async () => {
    setUp();
    for (let round = 0; round < 2; round++) {
      expect(await lookUp('kâr')).toEqual({ status: 200, meanings: ['yağış', 'kazanç'] });
      expect(await lookUp('kuş')).toEqual({ status: 200, meanings: ['hayvan'] });
      expect(await lookUp('kus')).toEqual({ status: 404, meanings: [] });
    }
  });

  it('asks tdk once per word', async () => {
    const { tdkCalls } = setUp();
    await lookUp('kâr');
    await lookUp('Kâr ');
    expect(tdkCalls()).toHaveLength(1);
  });

  it('reports an unreachable dictionary as an error, not as a missing word', async () => {
    mockNetwork((call) => (isDatabase(call) ? [] : new Response('', { status: 503 })));
    expect((await callRoute(getTdkMeaning, { query: { word: 'kar' } })).status).toBe(500);
  });

  it.each(['', '   ', 'a'.repeat(65)])('rejects %j', async (word) => {
    expect((await callRoute(getTdkMeaning, { query: { word } })).status).toBe(400);
  });
});

describe('get-ai-details', () => {
  const setUp = ({ geminiText = 'Arapça kökenlidir.' } = {}) => {
    const database = createDatabase({
      word_cache: [],
      rate_limits: [],
      words_db: ['kar', 'kâr', 'kitap'].map((word, id) => ({ id, word })),
    });
    const calls = mockNetwork((call) =>
      isDatabase(call) ? database.answer(call) : { candidates: [{ content: { parts: [{ text: geminiText }] } }] }
    );
    return { database, geminiCalls: () => calls.filter((call) => !isDatabase(call)) };
  };

  const analyse = (word: string, headers = {}) => callRoute(getAiDetails, { query: { word }, headers });

  it('asks the configured model once and then answers from the cache', async () => {
    const { geminiCalls } = setUp();
    expect(await analyse('kitap')).toMatchObject({ status: 200, body: { details: 'Arapça kökenlidir.' } });
    expect(await analyse('kitap')).toMatchObject({ status: 200, body: { details: 'Arapça kökenlidir.' } });
    expect(geminiCalls()).toHaveLength(1);
    expect(geminiCalls()[0].url.pathname).toContain(`/models/${GEMINI_MODEL}:generateContent`);
  });

  it('does not reuse the answer of a look-alike word', async () => {
    const { geminiCalls } = setUp();
    await analyse('kar');
    await analyse('kâr');
    expect(geminiCalls()).toHaveLength(2);
  });

  it.each(['yokböylebirkelime', '%', '*', 'k_r'])('does not spend a request on %s, which is not in the dictionary', async (word) => {
    const { geminiCalls } = setUp();
    expect((await analyse(word)).status).toBe(404);
    expect(geminiCalls()).toHaveLength(0);
  });

  it('does not call a known word unknown when the database fails', async () => {
    mockNetwork(databaseDown);
    expect((await analyse('kitap')).status).toBe(502);
  });

  it('does not cache an empty answer', async () => {
    const { database } = setUp({ geminiText: '' });
    expect((await analyse('kitap')).status).toBe(502);
    expect(database.tables.word_cache).toEqual([]);
  });

  it('limits visitors, except those who bring their own key', async () => {
    setUp({ geminiText: '' }); // empty answers are never cached, so every request counts
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await analyse('kitap')).status);
    expect(statuses).toEqual([502, 502, 502, 502, 502, 429]);
    expect((await analyse('kitap', { 'x-gemini-key': 'own-key' })).status).toBe(502);
  });
});

describe('submitFeedback', () => {
  const report = { type: 'report', category: 'typo', description: 'yazım', wordId: 5, wordName: 'kitap', userAgent: 'browser' };
  const send = (body: unknown, headers = {}) => callRoute(submitFeedback, { method: 'POST', body, headers });

  it('stores a report', async () => {
    const database = createDatabase({});
    mockNetwork(database.answer);
    expect(await send(report)).toMatchObject({ status: 200, body: { success: true } });
    expect(database.tables.submissions).toEqual([
      expect.objectContaining({ type: 'report', category: 'typo', word_id: 5, word_name: 'kitap', user_agent: 'browser' }),
    ]);
  });

  it('counts a visitor who keeps changing the user agent as one visitor', async () => {
    mockNetwork(createDatabase({}).answer);
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await send({ ...report, userAgent: `browser ${i}` })).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    expect((await send(report, { 'x-forwarded-for': '10.0.0.2, 172.16.0.1' })).status).toBe(200);
  });

  it.each([{ type: 'spam' }, { category: 'unknown' }, { wordName: ' ' }, { wordId: undefined }, { wordId: { a: 1 } }])('rejects %j', async (change) => {
    expect((await send({ ...report, ...change })).status).toBe(400);
  });
});

describe('track', () => {
  const event = { eventType: 'word_view', eventData: { word: 'kitap' }, userAgent: 'browser' };
  const send = (body: unknown) => callRoute(track, { method: 'POST', body, headers: { 'x-forwarded-for': '203.0.113.9' } });

  it('stores an event without the address of the visitor', async () => {
    const database = createDatabase({});
    mockNetwork(database.answer);
    expect((await send(event)).status).toBe(200);
    const [stored] = database.tables.analytics_events;
    expect(stored).toEqual({ event_type: 'word_view', event_data: { word: 'kitap' }, user_agent: 'browser', session_id: expect.stringMatching(/^[0-9a-f]{16}$/) });
  });

  it.each([
    ['an unknown event', { ...event, eventType: 'other' }],
    ['broken json', '{"eventType":'],
    ['an oversized body', { ...event, padding: 'x'.repeat(9000) }],
    ['an empty body', ''],
  ])('ignores %s', async (_name, body) => {
    const calls = mockNetwork(() => null);
    expect((await send(body)).status).toBe(204);
    expect(calls).toHaveLength(0);
  });
});

describe('languages', () => {
  it('returns clean lists in turkish order', async () => {
    mockNetwork(() => ({ origins: ['Türkçe', ' Çince', 'Cermence', 'Çince', '', null], immediates: null }));
    expect(await callRoute(languages)).toMatchObject({ status: 200, body: { origins: ['Cermence', 'Çince', 'Türkçe'], immediates: [] } });
  });

  it('keeps database details out of the error', async () => {
    mockNetwork(databaseDown);
    const { status, body } = await callRoute(languages);
    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toContain('10.1.2.3');
  });
});

describe('wordCounts', () => {
  const database = createDatabase({
    words_db: Array.from({ length: 2100 }, (_, i) => ({
      id: i + 1,
      originLanguage: i < 1500 ? 'Arapça' : ' Farsça',
      immediateLanguage: i === 0 ? 'Fransızca' : null,
      oldestDate: i % 2 ? 1500 : null,
    })),
  });

  it('counts the whole table by language and year', async () => {
    mockNetwork(database.answer);
    expect(await callRoute(wordCounts)).toMatchObject({
      status: 200,
      body: { origin: { 'Arapça': [[null, 750], [1500, 750]], 'Farsça': [[null, 300], [1500, 300]] }, immediate: { 'Fransızca': [[null, 1]], 'Bilinmiyor': [[1500, 1050], [null, 1049]] } },
    });
  });

  it('fails rather than leave a part of the table out', async () => {
    mockNetwork((call) => (call.url.searchParams.get('offset') === '1000' ? databaseDown() : database.answer(call)));
    const { status, headers } = await callRoute(wordCounts);
    expect(status).toBe(500);
    expect(headers).not.toHaveProperty('cache-control');
  });
});

describe('updateStats', () => {
  const run = (secret?: string) => callRoute(updateStats, { method: 'POST', headers: secret ? { 'x-cron-secret': secret } : {} });

  it.each([undefined, 'wrong'])('refuses the secret %s', async (secret) => {
    expect((await run(secret)).status).toBe(401);
  });

  it('counts every word and groups rare languages', async () => {
    const words: Row[] = Array.from({ length: 2100 }, (_, i) => ({ id: i + 1, originLanguage: i < 1500 ? 'Arapça' : 'Farsça', immediateLanguage: null }));
    words.push({ id: 2101, originLanguage: 'Sümerce', immediateLanguage: 'Arapça' });
    const database = createDatabase({ words_db: words });
    mockNetwork(database.answer);

    expect((await run('test-cron-secret')).status).toBe(200);
    expect(database.tables.cached_stats[0]).toMatchObject({
      lang_stats: [{ label: 'Arapça', value: 1500 }, { label: 'Farsça', value: 600 }, { label: 'Diğer', value: 1 }],
      immediate_lang_stats: [{ label: 'Diğer', value: 1 }, { label: 'Bilinmiyor', value: 2100 }],
    });
  });
});
