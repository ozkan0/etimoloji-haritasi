import { describe, expect, it } from 'vitest';
import { parseCachedEntries, parseTdkResponse } from '../lib/tdk';

const sense = (anlam: string, tam_adi?: string, ornek?: string) => ({
  anlam,
  ozelliklerListe: tam_adi ? [{ tam_adi }] : undefined,
  orneklerListe: ornek ? [{ ornek }] : undefined,
});

describe('parseTdkResponse', () => {
  it('keeps words that are spelled the same apart', () => {
    const data = [
      { madde: 'kur', lisan: 'Fransızca cours', anlamlarListe: [sense('Yabancı paraların ulusal para cinsinden değeri')] },
      { madde: 'kur', lisan: 'Fransızca cour', anlamlarListe: [sense('Karşı cinse ilgi göstererek onun hoşuna gitme')] },
    ];
    expect(parseTdkResponse(data, 'kur')).toMatchObject([
      { word: 'kur', origin: 'Fransızca cours', meanings: [{ text: 'Yabancı paraların ulusal para cinsinden değeri' }] },
      { word: 'kur', origin: 'Fransızca cour', meanings: [{ text: 'Karşı cinse ilgi göstererek onun hoşuna gitme' }] },
    ]);
  });

  it('leaves out towns and symbols, unless there is nothing else', () => {
    const horse = { madde: 'at', anlamlarListe: [sense('Binek hayvanı')] };
    const symbol = { madde: 'At', anlamlarListe: [sense('Astatin elementinin simgesi')] };
    expect(parseTdkResponse([symbol, horse], 'at')?.map((entry) => entry.word)).toEqual(['at']);
    expect(parseTdkResponse([symbol], 'at')?.map((entry) => entry.word)).toEqual(['At']);
  });

  it('collects labels, the first example that has text and the number of phrases', () => {
    const data = [
      {
        madde: 'göz',
        lisan: null,
        birlesikler: 'gözaltı, gözdağı',
        atasozu: [{ madde: 'göz atmak' }],
        anlamlarListe: [
          { anlam: 'Görme organı', ozelliklerListe: [{ tam_adi: 'isim' }, { tam_adi: 'anatomi' }], orneklerListe: [{ ornek: '  ' }] },
          sense('Bakış', undefined, 'Bir göz attı.'),
        ],
      },
    ];
    expect(parseTdkResponse(data, 'göz')).toEqual([
      {
        word: 'göz',
        origin: '',
        meanings: [{ type: 'isim, anatomi', text: 'Görme organı' }, { type: '', text: 'Bakış' }],
        example: 'Bir göz attı.',
        phrases: 3,
      },
    ]);
  });

  it('returns null when tdk has no entry', () => {
    expect(parseTdkResponse({ error: 'Sonuç bulunamadı' }, 'yokböylebirkelime')).toBeNull();
    expect(parseTdkResponse([], 'yokböylebirkelime')).toBeNull();
  });
});

describe('parseCachedEntries', () => {
  it('reads back what was saved', () => {
    const entries = [{ word: 'kar', origin: '', meanings: [{ type: 'isim', text: 'yağış' }] }];
    expect(parseCachedEntries(JSON.stringify(entries))).toEqual(entries);
  });

  it.each([null, undefined, '', '{broken', '{"meanings":[],"example":null}', '[{"type":"isim","text":"yağış"}]'])(
    'does not use %j',
    (cached) => {
      expect(parseCachedEntries(cached)).toBeNull();
    }
  );
});
