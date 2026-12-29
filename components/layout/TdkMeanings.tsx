import React, { useMemo } from 'react';
import { TdkEntry, TdkMeaning } from '../../lib/api';
import { splitHomonyms } from '../../lib/homonyms';
import { LanguageIndex } from '../../lib/mapWords';
import { Word } from '../../types/types';

interface TdkMeaningsProps {
  entries: TdkEntry[];
  word: Word;
  languageIndex: LanguageIndex;
}

const MAX_OTHER_MEANINGS = 3;

const textStyle: React.CSSProperties = { fontSize: '0.92rem', lineHeight: '1.55', margin: 0 };
const cardStyle: React.CSSProperties = { backgroundColor: 'var(--card-bg)', border: '1px solid var(--divider)', borderRadius: '10px', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '6px' };
const numberStyle: React.CSSProperties = { fontWeight: 700, fontSize: '0.75rem', color: 'var(--sidebar-text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' };
const typeStyle: React.CSSProperties = {
  fontWeight: 700,
  fontSize: '0.72rem',
  backgroundColor: 'var(--badge-bg)',
  color: 'var(--orange-accent)',
  padding: '2px 6px',
  borderRadius: '4px',
  whiteSpace: 'nowrap',
  textOverflow: 'ellipsis',
  overflow: 'hidden',
  maxWidth: '140px',
  lineHeight: 1.2,
  width: 'fit-content',
};

const EntryHeading = ({ entry }: { entry: TdkEntry }) => (
  <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', fontSize: '0.88rem' }}>
    <span style={{ fontWeight: 700, color: 'var(--sidebar-text-primary)' }}>{entry.word}</span>
    <span style={{ fontWeight: 600, fontSize: '0.78rem', color: 'var(--orange-accent)' }}>{entry.origin || 'Türkçe'}</span>
  </div>
);

const MeaningCard = ({ meaning, number }: { meaning: TdkMeaning; number?: number }) => (
  <div style={cardStyle}>
    {number !== undefined && <span style={numberStyle}>Anlam {number}</span>}
    {meaning.type && <span title={meaning.type} style={typeStyle}>{meaning.type}</span>}
    <p style={{ ...textStyle, color: 'var(--sidebar-text-primary)' }}>{meaning.text}</p>
  </div>
);

const TdkMeanings: React.FC<TdkMeaningsProps> = ({ entries, word, languageIndex }) => {
  const { own, others } = useMemo(() => splitHomonyms(entries, word, languageIndex), [entries, word, languageIndex]);
  if (own.length === 0) return <p style={textStyle}>TDK sözlüğünde kayıt bulunamadı.</p>;

  // needed when it is not clear which entry is meant, or when tdk spells the word differently
  const needsHeading = own.length > 1 || own[0].word !== word.word;

  return (
    <>
      {own.length > 1 && <span style={{ fontSize: '0.8rem', color: 'var(--sidebar-text-secondary)' }}>Aynı yazılan {own.length} kelime var:</span>}

      {own.map((entry, i) => (
        <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: own.length > 1 ? '8px' : 0 }}>
          {needsHeading && <EntryHeading entry={entry} />}
          {entry.meanings.map((meaning, idx) => (
            <MeaningCard key={idx} meaning={meaning} number={entry.meanings.length > 1 ? idx + 1 : undefined} />
          ))}
          {entry.example && (
            <p style={{ ...textStyle, fontStyle: 'italic', color: 'var(--sidebar-text-secondary)', margin: '2px 4px 0' }}>
              “{entry.example}”
            </p>
          )}
        </div>
      ))}

      {others.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px', padding: '12px 14px', borderRadius: '10px', border: '1px dashed var(--sidebar-border-color)' }}>
          <span style={numberStyle}>Aynı yazılan diğer {others.length > 1 ? 'kelimeler' : 'kelime'}</span>
          {others.map((entry, i) => (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <EntryHeading entry={entry} />
              <p style={{ ...textStyle, fontSize: '0.84rem', color: 'var(--sidebar-text-secondary)' }}>
                {entry.meanings.slice(0, MAX_OTHER_MEANINGS).map((meaning, idx) => (entry.meanings.length > 1 ? `${idx + 1}. ` : '') + meaning.text).join(' ')}
                {entry.meanings.length > MAX_OTHER_MEANINGS && ' …'}
              </p>
            </div>
          ))}
        </div>
      )}
    </>
  );
};

export default React.memo(TdkMeanings);
