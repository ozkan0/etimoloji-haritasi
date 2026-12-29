import { describe, expect, it } from 'vitest';
import { cleanText, splitSources } from '../utils/cleanText';
import { escapeHtml } from '../utils/escapeHtml';
import { escapeLike } from '../utils/escapeLike';
import { normalizeTurkish } from '../utils/normalizeTurkish';
import { searchPattern } from '../utils/searchPattern';
import { wordCacheKey } from '../utils/wordCacheKey';

describe('cleanText', () => {
  it.each([
    ['Farsça āb آب z "su" sözcüğünden', 'Farsça āb آب “su” sözcüğünden'],
    ['ὠκεανός z sözcüğü', 'ὠκεανός sözcüğü'],
    ['/s z/ ve ez z sesi', '/s z/ ve ez z sesi'],
    ['"mevla, Bizans"ta bir unvan" 1519"da', '“mevla, Bizans\'ta bir unvan” 1519\'da'],
    ['düdüğüne "siren"e talip', 'düdüğüne “siren”e talip'],
    ['abat-jour ""gün-kısan", "ışık-kısan", lamba siperi" sözcüğü', 'abat-jour “‘gün-kısan’, ‘ışık-kısan’, lamba siperi” sözcüğü'],
    ['( eski ) söz "bir " ile', '(eski) söz “bir” ile'],
    ['kapanmayan "tırnak', 'kapanmayan "tırnak'],
  ])('turns %s into %s', (text, clean) => {
    expect(cleanText(text)).toBe(clean);
  });
});

describe('splitSources', () => {
  it('keeps a translation in brackets with its quote', () => {
    const quote = 'bég [ Orhun Yazıtları (735) : beglik ogluŋun [beylik oğlunu] ]';
    expect(splitSources(`${quote}beylik [ (1500 yılından önce) ]`)).toEqual([quote, 'beylik [ (1500 yılından önce) ]']);
    expect(splitSources('as-sitt [hanımefendi] — Lugat (1300)')).toEqual(['as-sitt [hanımefendi] — Lugat (1300)']);
  });

  it('spells the names of the newspapers out', () => {
    expect(splitSources('[ c (1930) : boks ][ m (1994) ]')).toEqual(['[ Cumhuriyet (1930) : boks ]', '[ Milliyet (1994) ]']);
  });
});

describe('escapeLike', () => {
  it('makes wildcards literal', () => {
    expect(escapeLike('%')).toBe('\\%');
    expect(escapeLike('a_b*c\\d')).toBe('a\\_b\\*c\\\\d');
  });

  it('leaves ordinary words alone', () => {
    expect(escapeLike('hâlâ ışık')).toBe('hâlâ ışık');
  });
});

it('escapeHtml keeps text from becoming markup', () => {
  expect(escapeHtml(`<img src="x" onerror='a&b'>`)).toBe('&lt;img src=&quot;x&quot; onerror=&#39;a&amp;b&#39;&gt;');
});

describe('searchPattern', () => {
  const finds = (query: string, word: string) => new RegExp(searchPattern(query), 'iu').test(word);

  it.each([['goz', 'göz'], ['göz', 'göz'], ['istasyon', 'İstasyon'], ['İSTASYON', 'istasyon'], ['ISIK', 'ışık'], ['kagit', 'kâğıt'], ['hâlâ', 'hala']])(
    'lets %s find %s',
    (query, word) => {
      expect(finds(query, word)).toBe(true);
    }
  );

  it('does not let visitors write patterns of their own', () => {
    expect(searchPattern('.*')).toBe('');
    expect(finds('k.t', 'kat')).toBe(false);
  });
});

describe('wordCacheKey', () => {
  it.each([['kar', 'kâr'], ['kus', 'kuş'], ['hala', 'hâlâ'], ['sac', 'saç']])('keeps %s and %s apart', (a, b) => {
    expect(wordCacheKey(a)).not.toBe(wordCacheKey(b));
  });

  it('ignores case and surrounding spaces the turkish way', () => {
    expect(wordCacheKey(' IŞIK ')).toBe(wordCacheKey('ışık'));
    expect(wordCacheKey('İNCİ')).toBe(wordCacheKey('inci'));
  });
});

describe('normalizeTurkish', () => {
  it.each([['Kâr', 'kar'], ['ÇİĞDEM', 'cigdem'], ['IŞIK', 'isik'], ['ışık', 'isik'], ['  göz önü ', 'goz onu'], ['', '']])(
    'turns %j into %j',
    (input, expected) => {
      expect(normalizeTurkish(input)).toBe(expected);
    }
  );
});
