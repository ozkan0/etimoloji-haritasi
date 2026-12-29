import React from 'react';

const FLAG_CODES: Record<string, string> = {
  'Fransızca': 'fr', 'Türkçe': 'tr', 'Farsça': 'ir', 'İtalyanca': 'it', 'İngilizce': 'gb',
  'Arapça': 'sa', 'Almanca': 'de', 'Yunanca': 'gr', 'Hırvatça': 'hr', 'Çekçe': 'cz',
  'Japonca': 'jp', 'İspanyolca': 'es', 'Rusça': 'ru', 'Bulgarca': 'bg', 'Macarca': 'hu',
  'Moğolca': 'mn', 'Sogdca': 'ir', 'Rumca': 'gr', 'Sırpça': 'rs', 'Latince': 'va',
  'Azerbaycan Türkçesi': 'az', 'Ermenice': 'am', 'İbranice': 'il', 'Portekizce': 'pt',
  'Çince': 'cn',
};

const chipColor = (lang: string) => {
  let h = 0;
  for (const ch of lang) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h}, 45%, 42%)`;
};

// only stands next to the name of the language, so screen readers skip it
const LangIcon = ({ lang }: { lang: string }) => {
  const code = FLAG_CODES[lang];
  if (code) {
    return <img src={`https://flagcdn.com/w40/${code}.png`} alt="" style={{ width: '20px', height: '15px', borderRadius: '2px', objectFit: 'cover' }} />;
  }
  return (
    <span aria-hidden style={{
      width: '18px', height: '18px', borderRadius: '50%', backgroundColor: chipColor(lang),
      color: 'white', fontSize: '0.65rem', fontWeight: 800, display: 'inline-flex',
      alignItems: 'center', justifyContent: 'center', flexShrink: 0, lineHeight: 1,
    }}>
      {lang.charAt(0).toLocaleUpperCase('tr-TR')}
    </span>
  );
};

export default LangIcon;
