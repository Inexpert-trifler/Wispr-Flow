import React from 'react';
import { LOCALES } from '../locales.ts';
import type { Language, SpeechRecognitionState } from '../types';

interface VoiceControlsProps {
  recognitionState: SpeechRecognitionState;
  isListening: boolean;
  isSupported: boolean;
  errorMessage: string | null;
  statusMessage: string;
  onRecordingFile: (file: File) => void;
  onToggleRecord: () => void;
  onReplayQuestion?: () => void;
  isSpeakingQuestion?: boolean;
  disabled?: boolean;
  language?: Language;
}

export function VoiceControls({ recognitionState, isListening, isSupported, errorMessage, statusMessage, onRecordingFile, onToggleRecord, onReplayQuestion, isSpeakingQuestion, disabled, language = 'en-IN' }: VoiceControlsProps) {
  const t = LOCALES[language];
  return <div className="patient-voice-controls">
    <div className="patient-actions">
      {isSupported && <button type="button" className="patient-btn-submit" aria-pressed={isListening} onClick={onToggleRecord} disabled={disabled || recognitionState === 'processing'}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg>
        {isListening ? t.micListening : t.micTapToSpeak}
      </button>}
      {onReplayQuestion && <button type="button" className="patient-btn-secondary" onClick={onReplayQuestion} disabled={disabled || isListening || recognitionState === 'processing'}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></svg>
        {isSpeakingQuestion ? t.stopReading : t.listenQuestion}
      </button>}
    </div>
    {!isSupported && <small role="status">{t.voiceUnavailable}</small>}
    {errorMessage && <p role="alert" className="patient-error-banner">{errorMessage}</p>}
    {(recognitionState === 'processing' || isListening) && <small role="status">{statusMessage}</small>}
    {(!isSupported || errorMessage) && <label className="patient-field-label">{t.useAudioFile}
      <input type="file" accept="audio/*" disabled={disabled || isListening || recognitionState === 'processing'}
        onChange={e => { const file = e.target.files?.[0]; if (file) onRecordingFile(file); e.target.value = ''; }} /></label>}
  </div>;
}
