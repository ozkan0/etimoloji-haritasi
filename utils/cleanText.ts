// straight quotes become “ ”, and ‘ ’ inside of those. null when they do not pair up
const curlQuotes = (text: string): string | null => {
  let depth = 0;
  let lastOpened = -1;
  const curled = text.replace(/ ?"/g, (match, start: number) => {
    const at = start + match.length - 1;
    const startsWord = (at === 0 || lastOpened === at - 1 || /[\s([]/.test(text[at - 1])) && /[^\s.,;)]/.test(text[at + 1] ?? ' ');
    if (depth === 0 || startsWord) {
      depth++;
      lastOpened = at;
      return match.slice(0, -1) + (depth === 1 ? '“' : '‘');
    }
    depth--;
    return depth === 0 ? '”' : '’';
  });
  return depth === 0 ? curled : null;
};

// the texts were collected from web pages, which left marks in them
export const cleanText = (text: string): string => {
  const tidy = text
    // a lone z behind words in other alphabets: 'āb آب z "su"'
    .replace(/([^\P{L}\p{Script=Latin}]\S*) z(?=[\s.,;:)"]|$)/gu, '$1')
    .replace(/\( +/g, '(')
    .replace(/ +(?=[),.;](?:[\s)]|$))/g, '');

  // 1519"da stands for 1519'da, but in "siren"e it is a real quote
  const withApostrophes = tidy.replace(/(?<=[\p{L}\d.])"(?=\p{Ll})/gu, "'");
  return curlQuotes(withApostrophes) ?? curlQuotes(tidy) ?? withApostrophes;
};

const NEWSPAPERS: Record<string, string> = { c: 'Cumhuriyet', m: 'Milliyet' };

// the finds of a word follow each other without a gap: '"bey" [ Garib-name (1330) ]"okur" [ Thesaurus (1680) ]'
export const splitSources = (text: string): string[] =>
  text
    .split(/(?<= \])(?=\S)/)
    .map((find) => cleanText(find.replace(/\[ ([cm])(?= \(\d{4})/g, (_, paper: string) => `[ ${NEWSPAPERS[paper]}`)));
