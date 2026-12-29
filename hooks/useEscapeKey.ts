import { useEffect, useRef } from 'react';

// everything that can be closed with escape, most recently opened last. only that one reacts to the key
const openLayers: (() => void)[] = [];

const handleKeyDown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') openLayers.at(-1)?.();
};

export const useEscapeKey = (isOpen: boolean, onEscape: () => void) => {
  const onEscapeRef = useRef(onEscape);
  useEffect(() => {
    onEscapeRef.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    if (!isOpen) return;
    const close = () => onEscapeRef.current();
    if (openLayers.length === 0) document.addEventListener('keydown', handleKeyDown);
    openLayers.push(close);

    return () => {
      openLayers.splice(openLayers.indexOf(close), 1);
      if (openLayers.length === 0) document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);
};
