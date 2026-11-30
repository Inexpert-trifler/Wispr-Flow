import { useState, useEffect, useCallback, useRef } from 'react';

const preferred: Record<string, RegExp> = {
  en: /Tara|Veena|Neerja|Aditi|Samantha|Aria|Jenny|Sonia|Karen|Moira|Zira|Female/i,
  hi: /Lekha|Swara|Kalpana|Aditi|Female/i,
  kn: /Soumya|Sapna|Female/i,
};

export function useSpeechSynthesis() {
  const [isSpeaking, setSpeaking] = useState(false);
  const [error, setError] = useState('');
  const audio = useRef<HTMLAudioElement | null>(null);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const serial = useRef(0);
  const synth = window.speechSynthesis;
  const stop = useCallback(() => {
    serial.current++;
    audio.current?.pause(); audio.current = null;
    if (utterance.current) synth?.cancel();
    utterance.current = null;
    setSpeaking(false); setError('');
  }, [synth]);
  useEffect(() => { synth?.getVoices(); return stop; }, [synth, stop]);

  function speak(text: string, lang = 'en-IN', questionId?: string) {
    stop();
    const id = serial.current;
    const done = () => { if (serial.current === id) setSpeaking(false); };
    const unavailable = () => {
      if (serial.current === id) { setSpeaking(false); setError('Readback is unavailable. Please try again.'); }
    };
    setSpeaking(true);
    function deviceVoice() {
      if (serial.current !== id) return;
      if (!synth || !('SpeechSynthesisUtterance' in window)) { unavailable(); return; }
      const language = lang === 'mixed' ? 'en-IN' : lang;
      const prefix = language.split('-')[0];
      const voices = synth.getVoices().filter(v => v.lang.split(/[-_]/)[0] === prefix);
      const matches = voices.filter(v => preferred[prefix]?.test(v.name));
      const voice = matches.find(v => v.lang.replace('_','-') === language) || matches[0] || voices[0] || synth.getVoices().find(v => v.lang.startsWith(prefix));
      const speech = new SpeechSynthesisUtterance(text);
      if (voice) speech.voice = voice;
      speech.lang = voice?.lang || language;
      speech.rate = 0.92;
      speech.onend = done; speech.onerror = unavailable;
      utterance.current = speech; synth.speak(speech);
    }
    if (!questionId) { deviceVoice(); return; }
    const player = new Audio('/api/v1/patient/voice/questions/' + encodeURIComponent(questionId));
    audio.current = player;
    player.onended = done;
    player.play().catch(deviceVoice);
  }
  return { speak, stop, isSpeaking, error, isSupported: Boolean(synth), canPlayQuestions: typeof Audio !== 'undefined' };
}
