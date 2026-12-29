import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DailyGame } from '../lib/dailyGame';
import { createGame } from '../lib/gameQuestions';
import dailyGame from '../pages/api/dailyGame';
import { createDatabase, type Row } from './helpers/database';
import { databaseDown, mockNetwork, type NetworkCall } from './helpers/network';
import { callRoute } from './helpers/route';

const LANGUAGES = ['Arapça', 'Farsça', 'Fransızca', 'İtalyanca'];

interface Entry {
  madde: string;
  lisan: string;
  birlesikler?: string;
  anlamlarListe: { anlam: string; ozelliklerListe: { tam_adi: string }[] }[];
}

// the words "aarapça", "barapça", ... and what tdk says about them
const sense = (anlam: string, tam_adi = 'isim') => ({ anlam, ozelliklerListe: [{ tam_adi }] });
const entry = (word: string, language: string): Entry => ({ madde: word, lisan: `${language} kaynak`, birlesikler: 'bir, iki, üç', anlamlarListe: [sense(`${word} anlamı`)] });

const goodWords = LANGUAGES.flatMap((language) => [...'abcde'].map((letter) => ({ word: letter + language.toLocaleLowerCase('tr-TR'), language })));

const setUp = (badWords: { word: string; tdk?: unknown; etymology?: string }[] = []) => {
  const rows: Row[] = [
    ...badWords.map(({ word, etymology }) => ({ word, language: 'Arapça', etymology })),
    ...goodWords.map((word) => ({ ...word, etymology: undefined })),
  ].map(({ word, language, etymology }, id) => ({
    id,
    word,
    originLanguage: 'Eski Yunanca',
    immediateLanguage: language,
    etymology: etymology ?? `${language} kaynak "1. ${word} metni, 2. başka" sözcüğünden alıntıdır. ${language} sözcük Latince kaynak "a.a." sözcüğünden alıntıdır. Latince sözcük Eski Yunanca kaynak sözcüğünden alıntıdır.`,
  }));
  const database = createDatabase({ words_db: rows, word_cache: [] });
  const dictionary = new Map<string, unknown>([
    ...goodWords.map(({ word, language }) => [word, [entry(word, language)]] as const),
    ...badWords.map(({ word, tdk }) => [word, tdk] as const),
  ]);

  const world = { isTdkDown: false, isDatabaseDown: false };
  const answer = (call: NetworkCall) => {
    if (call.url.host === 'database.test') return world.isDatabaseDown ? databaseDown() : database.answer(call);
    return world.isTdkDown ? new Response('', { status: 503 }) : dictionary.get(call.url.searchParams.get('ara')!) ?? { error: 'Sonuç bulunamadı' };
  };
  return { world, calls: mockNetwork(answer) };
};

const days = (count: number) => Array.from({ length: count }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('createGame', () => {
  it('asks five questions with one right answer each', async () => {
    setUp();
    for (const date of days(5)) {
      const { questions } = await createGame(date);
      expect(new Set(questions.map(({ word }) => word)).size).toBe(5);
      for (const { word, hint, options, answer, journey } of questions) {
        expect(word).toBe(word[0] + answer.toLocaleLowerCase('tr-TR'));
        expect(hint).toBe(`${word} anlamı`);
        expect(new Set(options).size).toBe(4);
        // the word also went through latin and greek, those would not be wrong
        expect(journey).toEqual(['Eski Yunanca', 'Latince', answer, 'Türkçe']);
        expect(options.filter((option) => ['Latince', 'Yunanca', answer].includes(option))).toEqual([answer]);
      }
    }
  });

  it('does not ask for one language more than twice', async () => {
    setUp();
    for (const date of days(5)) {
      const answers = (await createGame(date)).questions.map(({ answer }) => answer);
      expect(LANGUAGES.filter((language) => answers.filter((answer) => answer === language).length > 2)).toEqual([]);
    }
  });

  it('gives everybody the same game, and a new one every day', async () => {
    setUp();
    const game = await createGame('2026-12-23');
    setUp();
    expect(await createGame('2026-12-23')).toEqual(game);
    expect((await createGame('2026-12-24')).questions).not.toEqual(game.questions);
  });

  const good = (word: string) => entry(word, 'Arapça');
  it.each([
    ['has namesakes', (word: string) => [good(word), good(word)]],
    ['comes from another language according to tdk', (word: string) => [entry(word, 'Farsça')]],
    ['is unknown to tdk', () => ({ error: 'Sonuç bulunamadı' })],
    ['is spelled differently by tdk', () => [good('başka')]],
    ['is no longer used', (word: string) => [{ ...good(word), anlamlarListe: [sense('eski bir anlam', 'eskimiş')] }]],
    ['is also a rude word', (word: string) => [{ ...good(word), anlamlarListe: [sense('bir anlam'), sense('başka bir anlam', 'argo')] }]],
    ['names its language in the meaning', (word: string) => [{ ...good(word), anlamlarListe: [sense('Arap alfabesinde bir harf')] }]],
    ['is rare', (word: string) => [{ ...good(word), birlesikler: undefined }]],
  ])('leaves out a word that %s', async (_reason, tdk) => {
    const badWords = [...'pqrs'].map((letter) => `${letter}kötü`);
    setUp(badWords.map((word) => ({ word, tdk: tdk(word) })));
    for (const date of days(8)) {
      const words = (await createGame(date)).questions.map(({ word }) => word);
      expect(words.filter((word) => badWords.includes(word))).toEqual([]);
    }
  });

  it('takes the meaning from our own texts while tdk is down', async () => {
    const { world } = setUp();
    world.isTdkDown = true;
    const { questions } = await createGame('2026-12-23');
    expect(questions).toHaveLength(5);
    for (const { word, hint } of questions) expect(hint).toBe(`${word} metni`);
  });

  it.each([
    ['its meaning is the word itself', (word: string) => `Arapça kaynak "${word}" sözcüğünden alıntıdır.`],
    ['it can come from two languages', () => 'Arapça kaynak veya Farsça kaynak "bir anlam" sözcüğünden alıntıdır.'],
    ['the text gives no meaning', () => 'Arapça kaynak sözcüğünden alıntıdır.'],
  ])('leaves out a word while tdk is down when %s', async (_reason, etymology) => {
    const badWords = [...'pqrs'].map((letter) => `${letter}kötü`);
    const { world } = setUp(badWords.map((word) => ({ word, etymology: etymology(word) })));
    world.isTdkDown = true;
    for (const date of days(8)) {
      const words = (await createGame(date)).questions.map(({ word }) => word);
      expect(words.filter((word) => badWords.includes(word))).toEqual([]);
    }
  });

  it('gives up when there are not enough words', async () => {
    mockNetwork(createDatabase({ words_db: [] }).answer);
    await expect(createGame('2026-12-23')).rejects.toThrow('No suitable words');
  });
});

describe('the route', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const play = async (now: string) => {
    vi.setSystemTime(new Date(now));
    const { status, body, headers } = await callRoute(dailyGame);
    return { status, game: body as DailyGame, cacheControl: headers['cache-control'] };
  };

  it('changes the game at midnight in turkey, and lets it be cached until then', async () => {
    setUp();
    const evening = await play('2026-12-10T20:59:00Z');
    expect(evening).toMatchObject({ status: 200, game: { date: '2026-12-10' }, cacheControl: 'public, max-age=0, s-maxage=60' });

    const night = await play('2026-12-10T21:00:00Z');
    expect(night).toMatchObject({ status: 200, game: { date: '2026-12-11' }, cacheControl: 'public, max-age=0, s-maxage=86400' });
  });

  it('works the questions out once a day', async () => {
    const { calls } = setUp();
    const first = await play('2026-12-12T08:00:00Z');
    const callCount = calls.length;
    expect((await play('2026-12-12T15:00:00Z')).game).toEqual(first.game);
    expect(calls).toHaveLength(callCount);
  });

  it('starts over after a failure', async () => {
    const { world } = setUp();
    world.isDatabaseDown = true;
    expect(await play('2026-12-14T08:00:00Z')).toEqual({ status: 500, game: { error: 'Bugünün kelimeleri yüklenemedi.' }, cacheControl: undefined });

    world.isDatabaseDown = false;
    expect((await play('2026-12-14T08:01:00Z')).status).toBe(200);
  });
});
