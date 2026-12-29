import { describe, expect, it } from 'vitest';
import languages from '../data/languages.json';
import { buildJourney, getJourneyLanguages } from '../lib/journey';
import { buildLanguageIndex, placeWord } from '../lib/mapWords';
import type { Language } from '../types/types';
import { makeWord } from './helpers/words';

const index = buildLanguageIndex(languages as unknown as Language[]);

const word = (originLanguage: string, immediateSourceLanguage: string | undefined, etymology_text = '') =>
  makeWord('kelime', { originLanguage, immediateSourceLanguage, etymology_text });

const teori = word(
  'Eski Yunanca',
  'Fransızca',
  'Fransızca théorie "1. gözlem [esk.], 2. nazariye [xviii]" sözcüğünden alıntıdır. Fransızca sözcük Geç Latince aynı anlama gelen theoria sözcüğünden alıntıdır. ' +
    'Bu sözcük Eski Yunanca theōría θεωρία z "görüş, bakış, gözlem" sözcüğünden alıntıdır. Daha fazla bilgi için teorem maddesine bakınız.'
);

describe('getJourneyLanguages', () => {
  it('reads the languages between origin and transit from the text', () => {
    expect(getJourneyLanguages(teori, index)).toEqual(['Eski Yunanca', 'Geç Latince', 'Fransızca', 'Türkçe']);
  });

  it('puts several of them in the order of the way', () => {
    const text =
      'Fransızca cadastre "ölçüm çizelgesi" sözcüğünden alıntıdır. Fransızca sözcük İtalyanca catastico sözcüğünden alıntıdır. ' +
      'Bu sözcük Orta Yunanca katástikhon sözcüğünden alıntıdır. Yunanca sözcük Latince catasta sözcüğünden alıntıdır.';
    expect(getJourneyLanguages(word('Latince', 'Fransızca', text), index)).toEqual(['Latince', 'Orta Yunanca', 'İtalyanca', 'Fransızca', 'Türkçe']);
  });

  it('does not take relatives of the word for stops', () => {
    const text =
      'Arapça ṣafīr "mavi taş" sözcüğünden alıntıdır. Arapça sözcük Eski Yunanca sáppheiros sözcüğü ile eş kökenlidir. ' +
      'Bu sözcük Aramice sapīr sözcüğünden alıntıdır. Aramice sözcük Sanskritçe sanipriya sözcüğünden alıntıdır.';
    expect(getJourneyLanguages(word('Sanskritçe', 'Arapça', text), index)).toEqual(['Sanskritçe', 'Aramice', 'Arapça', 'Türkçe']);
  });

  it('knows that reconstructed languages are only named in notes', () => {
    const text =
      'Fransızca ornithologie "kuşbilim" sözcüğünden alıntıdır. Fransızca sözcük Eski Yunanca órnis "kuş" sözcüğünden türetilmiştir. ' +
      '(NOT: Bu sözcük Hintavrupa Anadilinde yazılı örneği bulunmayan *or-nītho- biçiminden evrilmiştir.)';
    expect(getJourneyLanguages(word('Proto-Hint-Avrupa', 'Fransızca', text), index)).toEqual(['Proto-Hint-Avrupa', 'Eski Yunanca', 'Fransızca', 'Türkçe']);
  });

  it('does not lead a compound from one of its parts to the other', () => {
    const text =
      'Fransızca télévision "uzak-görüş" sözcüğünden alıntıdır. ' +
      'Fransızca sözcük Eski Yunanca têlos "uzak" ve Latince visio "görme, görüş" sözcüklerinin bileşiğidir.';
    expect(getJourneyLanguages(word('Latince', 'Fransızca', text), index)).toEqual(['Latince', 'Fransızca', 'Türkçe']);
  });

  it('gets by with the columns when there is no text', () => {
    expect(getJourneyLanguages(word('Eski Yunanca', 'Fransızca'), index)).toEqual(['Eski Yunanca', 'Fransızca', 'Türkçe']);
    expect(getJourneyLanguages(word('Arapça', undefined), index)).toEqual(['Arapça', 'Türkçe']);
  });

  it('is empty when the origin is unknown', () => {
    expect(getJourneyLanguages(word('Bilinmiyor', 'Fransızca'), index)).toEqual([]);
  });
});

describe('buildJourney', () => {
  it('leads through the place where the word is shown', () => {
    for (const [mode, stop] of [['origin', 0], ['immediate', 2]] as const) {
      const stops = buildJourney(teori, index, mode)!.stops;
      expect(stops.map(({ isWord }) => isWord)).toEqual([0, 1, 2, 3].map((i) => i === stop));
      expect(stops[stop].coordinates).toEqual(placeWord(teori, index, mode)!.coordinates);
    }
  });

  it('makes one stop of languages that share a place', () => {
    const stops = buildJourney(word('Latince', 'İtalyanca'), index, 'origin')!.stops;
    expect(stops.map(({ languages }) => languages)).toEqual([['Latince', 'İtalyanca'], ['Türkçe']]);
  });

  // names that first appear with a new word
  it.each(['Orta Yüksek Almanca', 'Yeni Almanca (Bavyera)', 'Almanca'])('finds a place for %s', (language) => {
    const [german] = buildJourney(word(language, 'Almanca'), index, 'immediate')!.stops;
    expect(german.languages[0]).toBe(language);
    expect(german.isWord).toBe(true);
  });

  it('leaves out stops without a place, but still names them', () => {
    const journey = buildJourney(word('Klingonca', 'Fransızca'), index, 'origin')!;
    expect(journey.languages).toEqual(['Klingonca', 'Fransızca', 'Türkçe']);
    expect(journey.stops.map(({ languages }) => languages)).toEqual([['Fransızca'], ['Türkçe']]);
  });

  it('is null when there is no way to draw', () => {
    expect(buildJourney(word('Türkiye Türkçesi', 'Türkiye Türkçesi'), index, 'origin')).toBeNull();
    expect(buildJourney(word('Bilinmiyor', undefined), index, 'origin')).toBeNull();
    expect(buildJourney(word('Klingonca', undefined), index, 'origin')).toBeNull();
  });
});
