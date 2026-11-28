import { useState, useEffect, useCallback, useRef } from 'react';
import { SpeechSynthesisState } from '../types';

export function useSpeechSynthesis() {
  const [isSupported, setIsSupported] = useState<boolean>(false);
  const [state, setState] = useState<SpeechSynthesisState>('idle');
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      setIsSupported(true);
    } else {
      setIsSupported(false);
      setState('unsupported');
    }

    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stop = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setState('idle');
    }
  }, []);

  const speak = useCallback(
    (text: string, lang = 'en-IN') => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }

      // Cancel any ongoing readback to avoid overlapped speech
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      // Map language
      utterance.lang = lang === 'mixed' ? 'hi-IN' : lang;
      utterance.rate = 0.95; // Slightly slower for clear comprehension

      utterance.onstart = () => {
        setState('speaking');
      };

      utterance.onend = () => {
        setState('idle');
      };

      utterance.onerror = (e) => {
        // Ignore canceled errors from intentional interruptions
        if (e.error !== 'canceled') {
          console.warn('Speech synthesis error:', e.error);
        }
        setState('idle');
      };

      utteranceRef.current = utterance;
      window.speechSynthesis.speak(utterance);
    },
    []
  );

  return {
    isSupported,
    state,
    isSpeaking: state === 'speaking',
    speak,
    stop,
  };
}
