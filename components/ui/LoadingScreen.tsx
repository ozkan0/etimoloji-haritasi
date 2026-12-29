import React, { useEffect, useState } from 'react';
import { albertSans } from '../../styles/fonts';

interface LoadingScreenProps {
  isLoading: boolean;
}

const LoadingScreen: React.FC<LoadingScreenProps> = ({ isLoading }) => {
  const [hasFadedOut, setHasFadedOut] = useState(false);

  useEffect(() => {
    if (isLoading) return;
    const timer = setTimeout(() => setHasFadedOut(true), 500);
    return () => {
      clearTimeout(timer);
      setHasFadedOut(false);
    };
  }, [isLoading]);

  if (hasFadedOut && !isLoading) return null;

  return (
    <div className={`loading-screen ${!isLoading ? 'fade-out' : ''} ${albertSans.className}`}>
      <div className="loading-content">
        <h1 className="title">Etimoloji Haritası</h1>
        <div className="loader-line"></div>
        <p className="subtitle">Veriler hazırlanıyor...</p>
      </div>

      <style jsx>{`
        .loading-screen {
          position: fixed;
          top: 0;
          left: 0;
          width: 100vw;
          height: 100vh;
          background: var(--detailspanel-bg);
          color: var(--sidebar-text-primary);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 9999;
          transition: opacity 0.5s ease-in-out, visibility 0.5s ease-in-out;
        }

        .fade-out {
          opacity: 0;
          visibility: hidden;
        }

        .loading-content {
          text-align: center;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 20px;
        }

        .title {
          font-size: 3rem;
          font-weight: 700;
          margin: 0;
          letter-spacing: -1px;
          animation: fadeUp 0.8s ease-out;
        }

        .subtitle {
          font-size: 0.9rem;
          opacity: 0.6;
          margin: 0;
          font-weight: 400;
          animation: fadeUp 1s ease-out;
        }

        .loader-line {
          width: 200px;
          height: 4px;
          background: var(--journey);
          border-radius: 2px;
          animation: loadWidth 1.5s ease-in-out infinite;
        }

        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes loadWidth {
          0% { transform: scaleX(0); opacity: 0; }
          50% { transform: scaleX(0.5); opacity: 1; }
          100% { transform: scaleX(1); opacity: 0; }
        }
      `}</style>
    </div>
  );
};

export default LoadingScreen;