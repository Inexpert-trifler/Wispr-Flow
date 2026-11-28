import { useState, useEffect, useRef, useCallback } from 'react';
import { SpeechRecognitionState } from '../types';

interface SpeechRecognitionHookOptions {
  lang?: string;
  onFinalTranscript?: (text: string) => void;
  onError?: (error: string) => void;
}

// Window interface augmentation for browser speech recognition
type IWindow = typeof window & {
  SpeechRecognition?: any;
  webkitSpeechRecognition?: any;
};

export function useSpeechRecognition({
  lang = 'en-IN',
  onFinalTranscript,
  onError,
}: SpeechRecognitionHookOptions = {}) {
  const [isSupported, setIsSupported] = useState<boolean>(false);
  const [state, setState] = useState<SpeechRecognitionState>('idle');
  const [transcript, setTranscript] = useState<string>('');
  const [interimTranscript, setInterimTranscript] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const isExplicitStopRef = useRef<boolean>(false);

  // Check browser support on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const win = window as IWindow;
      const SpeechRecognitionConstructor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (SpeechRecognitionConstructor) {
        setIsSupported(true);
      } else {
        setIsSupported(false);
        setErrorMessage('Browser speech recognition not supported. You can type your response.');
      }
    }
  }, []);

  const stopListening = useCallback(() => {
    isExplicitStopRef.current = true;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore already stopped
      }
    }
    setState('idle');
    setInterimTranscript('');
  }, []);

  const startListening = useCallback(() => {
    if (typeof window === 'undefined') return;
    const win = window as IWindow;
    const SpeechRecognitionConstructor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionConstructor) {
      const err = 'Speech recognition is not supported in this browser. Please type your answers.';
      setErrorMessage(err);
      setState('error');
      if (onError) onError(err);
      return;
    }

    // Stop existing instance if any
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {}
    }

    isExplicitStopRef.current = false;
    setErrorMessage(null);

    try {
      const recognition = new SpeechRecognitionConstructor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      // Map language code appropriately
      recognition.lang = lang === 'mixed' ? 'hi-IN' : lang;

      recognition.onstart = () => {
        setState('listening');
      };

      recognition.onresult = (event: any) => {
        let currentInterim = '';
        let currentFinal = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const item = event.results[i];
          if (item.isFinal) {
            currentFinal += item[0].transcript;
          } else {
            currentInterim += item[0].transcript;
          }
        }

        if (currentFinal) {
          setTranscript((prev) => {
            const updated = prev ? `${prev} ${currentFinal.trim()}` : currentFinal.trim();
            if (onFinalTranscript) onFinalTranscript(updated);
            return updated;
          });
        }
        setInterimTranscript(currentInterim);
      };

      recognition.onerror = (event: any) => {
        let msg = 'Voice recognition error occurred.';
        if (event.error === 'not-allowed' || event.error === 'permission-denied') {
          msg = 'Microphone permission was denied. You can continue by typing below.';
        } else if (event.error === 'no-speech') {
          msg = 'No speech was detected. Please try speaking again or type your answer.';
        } else if (event.error === 'audio-capture') {
          msg = 'No microphone hardware found. Please use the text input below.';
        } else if (event.error === 'network') {
          msg = 'Speech recognition network error. Please verify connection or type your answer.';
        }

        setErrorMessage(msg);
        setState('error');
        if (onError) onError(msg);
      };

      recognition.onend = () => {
        if (!isExplicitStopRef.current && state === 'listening') {
          setState('idle');
        }
        setInterimTranscript('');
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err: any) {
      const msg = err.message || 'Could not access microphone.';
      setErrorMessage(msg);
      setState('error');
      if (onError) onError(msg);
    }
  }, [lang, state, onError, onFinalTranscript]);

  const resetTranscript = useCallback(() => {
    setTranscript('');
    setInterimTranscript('');
    setErrorMessage(null);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {}
      }
    };
  }, []);

  return {
    isSupported,
    state,
    transcript,
    interimTranscript,
    errorMessage,
    startListening,
    stopListening,
    resetTranscript,
    setTranscript,
  };
}
