import { describe, expect, it } from 'vitest';
import languages from '../data/languages.json';
import type { TdkEntry } from '../lib/api';
import { splitHomonyms } from '../lib/homonyms';
import { buildLanguageIndex } from '../lib/mapWords';
import type { Language, Word } from '../types/types';
import { makeWord } from './helpers/words';

const index = buildLanguageIndex(languages as unknown as Language[]);

const entry = (word: string, origin: string, ...texts: string[]): TdkEntry => ({
  word,
  origin,
  meanings: texts.map((text) => ({ type: 'isim', text })),
});

const split = (word: Word, entries: TdkEntry[]) => {
  const { own, others } = splitHomonyms(entries, word, index);
  return { own: own.map((found) => entries.indexOf(found)), others: others.map((found) => entries.indexOf(found)) };
};

describe('splitHomonyms', () => {
  it('finds the entry by the word it comes from', () => {
    const kur = makeWord('kur', {
      originLanguage: 'Proto-Hint-Avrupa',
      immediateSourceLanguage: 'Fransızca',
      etymology_text: 'Fransızca cours "1. akım, seyir, rota, 3. döviz fiyatı" sözcüğünden alıntıdır. Fransızca sözcük Latince cursus "koşu" sözcüğünden evrilmiştir.',
    });
    const courtship = entry('kur', 'Fransızca cour', 'Karşı cinse ilgi göstererek onun hoşuna gitme');
    const rate = entry('kur', 'Fransızca cours', 'Yabancı paraların ulusal para cinsinden değeri');
    expect(split(kur, [courtship, rate])).toEqual({ own: [1], others: [0] });
  });

  it('finds the entry by its meaning when both words are turkish', () => {
    const yüz = makeWord('yüz', {
      originLanguage: 'Proto-Türkçe',
      immediateSourceLanguage: 'Eski Türkçe',
      etymology_text: 'Eski Türkçe ǖz/yüz "1. bir şeyin üzeri, satıh, yüzey, 2. çehre" biçiminden evrilmiştir.',
    });
    const number = entry('yüz', '', 'Doksan dokuzdan sonra gelen sayının adı');
    const face = entry('yüz', '', 'Başta alın, göz, burun ve ağzın bulunduğu ön bölüm; sima, çehre', 'Bir şeyin dış tarafı; satıh, yüzey');
    expect(split(yüz, [number, face])).toEqual({ own: [1], others: [0] });
  });

  it('only accepts another spelling when the source word is the same', () => {
    const hal = makeWord('hal', { etymology_text: 'Arapça ḥāl "1. dönüm, dönüşüm, 2. durum" sözcüğünden alıntıdır.' });
    const solution = entry('hal', 'Arapça ḥall', 'Çözme, çözülme');
    const market = entry('hal', 'Fransızca halle', 'Sebze ve meyvenin satıldığı yer');
    const state = entry('hâl', 'Arapça ḥāl', 'Durum');
    expect(split(hal, [solution, market, state])).toEqual({ own: [2], others: [0, 1] });

    const nar = makeWord('nar', { originLanguage: 'Farsça', etymology_text: 'Farsça nār "nar ağacı ve meyvası" sözcüğünden alıntıdır.' });
    expect(split(nar, [entry('nâr', 'Arapça nār', 'Ateş'), entry('nar', 'Farsça nār, enār', 'Bir ağaç')])).toEqual({ own: [1], others: [] });
  });

  it('shows entries together when it cannot tell them apart', () => {
    const word = makeWord('kara', { originLanguage: 'Türkçe', etymology_text: '' });
    expect(split(word, [entry('kara', '', 'En koyu renk'), entry('kara', '', 'Yeryüzünün denizle örtülü olmayan bölümü')])).toEqual({ own: [0, 1], others: [] });
  });

  it('always shows something', () => {
    expect(split(makeWord('kitap'), [entry('kitap', 'Rumence ceva', 'Başka bir şey')])).toEqual({ own: [0], others: [] });
    expect(split(makeWord('kitab'), [entry('kitap', 'Farsça', 'Başka bir şey')])).toEqual({ own: [0], others: [] });
  });
});
