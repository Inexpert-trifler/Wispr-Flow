import { useCallback, useEffect, useRef, useState } from 'react';
import { speechWav } from './audio';
import { LOCALES } from '../locales.ts';
import type { Language, SpeechRecognitionState } from '../types';

interface Options { lang?: Language; onFinalTranscript?: (chunk: string) => void; onError?: (message: string) => void }
interface Capture { recorder: MediaRecorder; stream: MediaStream; timer: number }

export function useSpeechRecognition({ lang, onFinalTranscript, onError }: Options = {}) {
  const t = LOCALES[lang || 'en-IN'];
  const [state, setState] = useState<SpeechRecognitionState>('idle');
  const [errorMessage, setError] = useState<string | null>(null);
  const [statusMessage, setStatus] = useState('');
  const capture = useRef<Capture | null>(null);
  const pending = useRef<AbortController | null>(null);
  const release = useCallback(() => {
    const item = capture.current;
    if (!item) return;
    capture.current = null;
    clearTimeout(item.timer);
    item.recorder.onstop = item.recorder.ondataavailable = item.recorder.onerror = null;
    if (item.recorder.state !== 'inactive') item.recorder.stop();
    item.stream.getTracks().forEach(track => track.stop());
  }, []);
  const cancel = useCallback(() => {
    pending.current?.abort();
    pending.current = null;
    release();
  }, [release]);
  useEffect(() => cancel, [cancel, lang]);

  function fail(error: unknown, controller: AbortController) {
    if (controller.signal.aborted) return;
    cancel();
    const message = error instanceof DOMException && error.name === 'NotAllowedError'
      ? t.micDenied
      : error instanceof DOMException && error.name === 'NotFoundError' ? t.noMicrophone
      : error instanceof Error ? error.message : 'Unable to record. Please check your microphone.';
    setError(message); setState('error'); onError?.(message);
  }
  async function transcribe(clip: Blob, controller: AbortController) {
    setState('processing'); setStatus(t.transcribing);
    try {
      const wav = await speechWav(clip);
      const response = await fetch('/api/v1/patient/voice/transcribe', {
        method: 'POST', body: wav, credentials: 'same-origin', signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.text) throw new Error(data.error?.message || 'Could not transcribe the recording. Please try again.');
      if (controller.signal.aborted) return;
      onFinalTranscript?.(data.text);
      pending.current = null; setState('idle'); setStatus('');
    } catch (error) { fail(error, controller); }
  }
  function begin() {
    cancel(); setError(null);
    const controller = new AbortController();
    pending.current = controller;
    return controller;
  }
  async function startListening() {
    if (pending.current) return;
    const controller = begin();
    setState('processing'); setStatus(t.openingMic);
    const permissionTimer = window.setTimeout(() => fail(new Error(t.micDenied), controller), 30000);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true } });
      if (controller.signal.aborted) { stream.getTracks().forEach(track => track.stop()); return; }
      try {
        const recorder = new MediaRecorder(stream);
        const chunks: Blob[] = [];
        recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
        recorder.onstop = () => {
          const clip = new Blob(chunks, { type: recorder.mimeType });
          release();
          if (!controller.signal.aborted) void transcribe(clip, controller);
        };
        recorder.onerror = () => fail(new Error('Recording stopped unexpectedly. Please check your microphone.'), controller);
        recorder.start();
        capture.current = { recorder, stream, timer: window.setTimeout(stopListening, 59000) };
        setState('listening'); setStatus(t.listeningNow);
      } catch (error) { stream.getTracks().forEach(track => track.stop()); throw error; }
    } catch (error) { fail(error, controller); }
    finally { clearTimeout(permissionTimer); }
  }
  function stopListening() {
    const item = capture.current;
    if (item?.recorder.state === 'recording') {
      setState('processing'); setStatus(t.finishingRecording);
      item.recorder.stop();
    }
  }
  const resetTranscript = useCallback(() => {
    cancel(); setError(null); setState('idle'); setStatus('');
  }, [cancel]);
  return {
    state, errorMessage, statusMessage, startListening, stopListening, resetTranscript,
    isSupported: typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined',
    useRecording: (file: File) => { if (!pending.current) void transcribe(file, begin()); },
  };
}
