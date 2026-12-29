import React, { useCallback, useEffect, useState } from 'react';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import { getDailyGame } from '../../../lib/api';
import { formatDay, GameProgress, GameQuestion, readProgress, saveAnswer, shareText, startGame, todayInTurkey } from '../../../lib/dailyGame';
import LangIcon from '../../ui/LangIcon';
import Toast from '../../ui/Toast';

interface DailyGameProps {
  onClose: () => void;
  onShowWord: (id: GameQuestion['id']) => void;
}

const HOME = 'Türkçe';
const RESULTS = ['hiçbirini bilemedin', "1'ini bildin", "2'sini bildin", "3'ünü bildin", "4'ünü bildin", 'hepsini bildin'];

// the way of the word as it is drawn on the map. its start is missing until the question is answered
const Route = ({ journey }: { journey: string[] | null }) => (
  <ol className="game-route" data-known={journey !== null}>
    {(journey ?? ['', HOME]).map((language, i) => (
      <li key={i} style={{ '--stop': i } as React.CSSProperties}>
        <span className="journey-stop-number">{journey ? i + 1 : i === 0 && '?'}</span>
        <span className="game-route-name">{language}</span>
      </li>
    ))}
  </ol>
);

const DailyGame: React.FC<DailyGameProps> = ({ onClose, onShowWord }) => {
  const [progress, setProgress] = useState<GameProgress | null>(() => {
    const saved = readProgress();
    return saved?.game.date === todayInTurkey() ? saved : null;
  });
  const [step, setStep] = useState(progress?.answers.length ?? 0);
  const [hasFailed, setHasFailed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const clearNotice = useCallback(() => setNotice(null), []);

  useEscapeKey(true, onClose);

  const isMissing = progress === null && !hasFailed;
  useEffect(() => {
    if (!isMissing) return;
    let isMounted = true;
    getDailyGame()
      .then((game) => {
        if (!isMounted) return;
        const started = startGame(game);
        setProgress(started);
        setStep(started.answers.length);
      })
      .catch((err) => {
        console.error('Daily game error:', err);
        if (isMounted) setHasFailed(true);
      });
    return () => { isMounted = false; };
  }, [isMissing]);

  const handleShare = async () => {
    if (!progress) return;
    const text = shareText(progress, `${window.location.origin}/?oyun`);
    try {
      // phones have a menu for this, elsewhere the text is copied
      if (window.matchMedia('(pointer: coarse)').matches && navigator.share) {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
        setNotice('Sonuç kopyalandı');
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') setNotice('Sonuç paylaşılamadı');
    }
  };

  const renderQuestion = ({ game: { questions }, answers }: GameProgress) => {
    const { word, hint, options, answer, journey, id } = questions[step];
    const given = answers[step];
    const stateOf = (option: string) =>
      given === undefined ? undefined : option === answer ? 'right' : option === given ? 'wrong' : 'unused';

    return (
      <>
        <div>
          <h3 className="game-word">{word}</h3>
          <p className="game-hint">{hint}</p>
        </div>

        <Route key={`${step}-${given}`} journey={given === undefined ? null : journey} />

        <div>
          <p className="game-question" role="status">
            {given === undefined ? 'Türkçeye hangi dilden geçti?' : given === answer ? 'Doğru bildin' : `Doğru cevap ${answer}`}
          </p>
          <div className="game-options">
            {options.map((option) => (
              <button
                key={option}
                type="button"
                className="game-option"
                data-state={stateOf(option)}
                disabled={given !== undefined}
                onClick={() => progress && setProgress(saveAnswer(progress, option))}
              >
                <LangIcon lang={option} />
                {option}
                {stateOf(option) === 'right' && <span className="game-mark right" aria-hidden>✓</span>}
                {stateOf(option) === 'wrong' && <span className="game-mark wrong" aria-hidden>✗</span>}
              </button>
            ))}
          </div>
        </div>

        <div className="game-actions" style={{ visibility: given === undefined ? 'hidden' : 'visible' }}>
          <button type="button" className="game-button" onClick={() => onShowWord(id)}>Haritada göster</button>
          <button type="button" className="game-button primary" onClick={() => setStep(step + 1)}>
            {step + 1 < questions.length ? 'Sıradaki kelime' : 'Sonucu gör'}
          </button>
        </div>
      </>
    );
  };

  const renderResult = ({ game: { questions }, answers, streak }: GameProgress) => (
    <>
      <div>
        <h3 className="game-score">
          {questions.length} kelimeden {RESULTS[questions.filter(({ answer }, i) => answers[i] === answer).length]}
        </h3>
        {streak > 1 && <p className="game-hint">{streak} gündür üst üste oynuyorsun</p>}
      </div>

      <ul className="game-results">
        {questions.map(({ id, word, answer }, i) => {
          const isRight = answers[i] === answer;
          return (
            <li key={id}>
              <button type="button" onClick={() => onShowWord(id)} title="Haritada göster">
                <span className={`game-mark ${isRight ? 'right' : 'wrong'}`} role="img" aria-label={isRight ? 'Doğru' : 'Yanlış'}>{isRight ? '✓' : '✗'}</span>
                <b>{word}</b>
                <span>{answer}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="game-actions">
        <button type="button" className="game-button primary" onClick={handleShare}>Sonucu paylaş</button>
      </div>
      <p className="game-note">Yeni kelimeler gece yarısı gelir.</p>
    </>
  );

  return (
    <div className="game-overlay" onClick={onClose}>
      <div className="game-window" role="dialog" aria-modal="true" aria-label="Günün oyunu" onClick={(e) => e.stopPropagation()}>
        <div className="game-header">
          <h2>Günün Oyunu</h2>
          <button type="button" onClick={onClose} className="icon-close-button" aria-label="Oyunu kapat">&times;</button>
        </div>

        <div className="game-body">
          {progress && (
            <div className="game-progress">
              {progress.game.questions.map(({ id, answer }, i) => (
                <i key={id} data-state={i === step ? 'current' : undefined} data-answer={i < progress.answers.length ? (progress.answers[i] === answer ? 'right' : 'wrong') : undefined} />
              ))}
              <span>{formatDay(progress.game.date)}</span>
            </div>
          )}

          {progress ? (
            step < progress.game.questions.length ? renderQuestion(progress) : renderResult(progress)
          ) : hasFailed ? (
            <>
              <p className="game-note">Bugünün kelimeleri yüklenemedi. Bağlantını kontrol edip yeniden dene.</p>
              <div className="game-actions">
                <button type="button" className="game-button primary" onClick={() => setHasFailed(false)}>Tekrar dene</button>
              </div>
            </>
          ) : (
            <p className="game-note">Bugünün kelimeleri hazırlanıyor…</p>
          )}
        </div>
      </div>
      <Toast message={notice} onDone={clearNotice} />
    </div>
  );
};

export default DailyGame;
