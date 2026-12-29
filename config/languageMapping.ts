// other spellings in the etymology texts, and the name the word table uses for the same language
export const LANGUAGE_SPELLINGS: Record<string, string> = {
  'Hintavrupa Anadili': 'Proto-Hint-Avrupa',
  'Aramice/Süryanice': 'Aramice-Süryanice',
  'Germence': 'Cermence',
  'Akatça': 'Akadca',
  'Sümerce': 'Sumerce',
  'Holandaca': 'Hollandaca',
  'Felemenkçe': 'Hollandaca',
  'Ana Türkçe': 'Proto-Türkçe',
  'Çağatay Türkçesi': 'Çağatayca',
  'Yeni Yunanca': 'Yunanca',
  'Rumca': 'Yunanca',
  'Türkiye Türkçesi': 'Türkçe',
  'Yeni Türkçe': 'Türkçe',
  'İzlanda dili': 'İzlandaca',
};

// languages without a region of their own in data/languages.json, and the region they are shown in.
// variants such as "Eski Yunanca" or "İtalyanca (Sicilya)" find their region without being listed here
export const LANGUAGE_REGIONS: Record<string, string> = {
  // Turkic / Central Asian
  'Proto-Türkçe': 'Eski Türkçe',
  'Karahanlıca': 'Eski Türkçe',
  'Uygurca': 'Eski Türkçe',
  'Yakutça': 'Eski Türkçe',
  'Çuvaşça': 'Eski Türkçe',

  'Çağatayca': 'Orta Türkçe',
  'Kıpçakça': 'Orta Türkçe',
  'Harezmce': 'Orta Türkçe',
  'Kazakça': 'Orta Türkçe',
  'Özbekçe': 'Orta Türkçe',
  'Türkmence': 'Orta Türkçe',
  'Kırgızca': 'Orta Türkçe',
  'Tatarca': 'Orta Türkçe',

  'Eski Anadolu Türkçesi': 'Türkçe',
  'Osmanlıca': 'Türkçe',
  'Azerice': 'Türkçe',
  'Azerbaycan Türkçesi': 'Türkçe',
  'Gagauzca': 'Türkçe',

  'Karaçay-Balkar Türkçesi': 'Abhazca',
  'Hotan Sakacası': 'Toharca',

  // Meso & Levant
  'Akadca': 'Süryanice',
  'Sumerce': 'Süryanice',
  'Aramice': 'Süryanice',
  'Aramice-Süryanice': 'Süryanice',
  'Ugarit dili': 'Süryanice',
  'Fenike dili': 'Süryanice',

  // Iranian & Indian
  'Avestaca': 'Farsça',
  'Proto-İranca': 'Farsça',
  'Sanskritçe': 'Hintçe',
  'Pali': 'Hintçe',
  'Urduca': 'Hintçe',
  'Malayalam': 'Dravidce',
  'Tamilce': 'Dravidce',

  // European
  'Cermence': 'Almanca',
  'Frank dili': 'Almanca',
  'Norveççe': 'Norsça',
  'Danca': 'Norsça',
  'İsveççe': 'Norsça',
  'İzlandaca': 'Norsça',
  'Gaelce': 'Kelt dilleri',
  'Galce': 'Kelt dilleri',
  'Venedikçe': 'İtalyanca',
  'Etrüskçe': 'Latince',
  'Provansal': 'Fransızca',
  'Katalanca': 'İspanyolca',
  'Roma dili': 'Çingenece',

  // Others
  'Kongo dili': 'Tshiluba',
  'Tupi': 'Tupi-Guarani',
  'Taino': 'Karib',
};

// words that only narrow a language down
export const LANGUAGE_VARIANTS = ['Eski', 'Orta', 'Yeni', 'Geç', 'Arkaik', 'Modern', 'Klasik', 'Proto', 'Ana', 'Yüksek', 'Aşağı'];
