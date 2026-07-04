import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { albertSans } from '../../styles/fonts';

interface ToastProps {
  message: string | null;
  onDone: () => void;
}

const Toast: React.FC<ToastProps> = ({ message, onDone }) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onDone, 2500);
    return () => clearTimeout(timer);
  }, [message, onDone]);

  if (!mounted || !message) return null;

  return createPortal(
    <div className={albertSans.className} role="status" style={{
      position: 'fixed',
      bottom: '84px',
      left: '50%',
      transform: 'translateX(-50%)',
      backgroundColor: 'var(--sidebar-main-bg)',
      color: 'var(--sidebar-text-primary)',
      border: '1px solid var(--sidebar-border-color)',
      borderRadius: '999px',
      padding: '10px 20px',
      fontSize: '0.88rem',
      fontWeight: 600,
      boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
      zIndex: 10000,
      animation: 'toastIn 0.2s ease-out',
      maxWidth: '90vw',
      textAlign: 'center',
    }}>
      <style>{`@keyframes toastIn { from { opacity: 0; transform: translate(-50%, 8px); } to { opacity: 1; transform: translate(-50%, 0); } }`}</style>
      {message}
    </div>,
    document.body
  );
};

export default Toast;
