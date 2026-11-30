import React, { useEffect, useRef, useState } from 'react';
import { IntakeState } from './types';
import { defaultPatientClient, PatientApiClient } from './api';
import { LOCALES } from './locales.ts';
import { useSpeechRecognition } from './voice/useSpeechRecognition';
import { useSpeechSynthesis } from './voice/useSpeechSynthesis';
import { VoiceControls } from './components/VoiceControls';
import { UrgentNotice } from './components/UrgentNotice';

export interface IntakeScreenProps {
  state: IntakeState;
  apiClient?: PatientApiClient;
  onUpdateState: (next: IntakeState) => void;
  onProceedToReview?: () => void;
}

export function IntakeScreen({ state, apiClient = defaultPatientClient, onUpdateState, onProceedToReview }: IntakeScreenProps) {
  const { question, language, urgent } = state;
  const t = LOCALES[language];
  const [draft, setDraft] = useState('');
  const [mode, setMode] = useState<'text' | 'voice'>('text');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lastRequest = useRef({ fingerprint: '', id: '' });
  const { speak, stop, isSpeaking, canPlayQuestions: canRead, error: readError } = useSpeechSynthesis();
  const mic = useSpeechRecognition({ lang: language, onFinalTranscript: chunk => {
    setDraft(prev => [prev, chunk].filter(Boolean).join(' ')); setMode('voice');
  }});
  const blocked = urgent.flagged && !urgent.acknowledged;
  const recording = mic.state === 'listening' || mic.state === 'processing';
  const questionHeading = useRef<HTMLHeadingElement>(null);
  const { resetTranscript } = mic;

  useEffect(() => {
    setDraft(''); setMode('text'); setError(''); resetTranscript(); stop();
    questionHeading.current?.focus({ preventScroll: true });
  }, [question?.id, resetTranscript, stop]);

  function advance(next: IntakeState) {
    onUpdateState(next);
    if (!next.question && !(next.urgent.flagged && !next.urgent.acknowledged)) onProceedToReview?.();
  }
  async function run(action: () => Promise<IntakeState>) {
    setBusy(true); setError(''); stop();
    try { advance(await action()); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to save your changes.'); }
    finally { setBusy(false); }
  }
  function send(skip: boolean) {
    if (busy || recording || !question || blocked || (!skip && !draft.trim())) return;
    const fingerprint = JSON.stringify([state.revision, question.id, skip, draft.trim(), mode]);
    if (lastRequest.current.fingerprint !== fingerprint) lastRequest.current = { fingerprint, id: crypto.randomUUID() };
    const payload = { question_id: question.id, expected_revision: state.revision, client_request_id: lastRequest.current.id };
    void run(() => skip ? apiClient.skipQuestion(payload) : apiClient.submitAnswer({ ...payload, text: draft.trim(), input_mode: mode }));
  }
  return <section className="patient-container patient-work-card" lang={language === 'mixed' ? 'en-IN' : language}>
    <UrgentNotice state={state} onAcknowledge={() => run(() => apiClient.acknowledgeUrgent(state.revision))} busy={busy} />
    {error && <div className="patient-error-banner" role="alert"><p>{error}</p><button className="patient-link-button" disabled={busy} onClick={() => run(async () => {
      const latest = await apiClient.getActiveSession(); if (!latest) throw new Error('Session expired. Refresh the page to start again.'); return latest;
    })}>{t.reload}</button></div>}
    {!blocked && (question ? <>
      <div className="patient-kicker">{t.question}{question.skippable && <span>{t.optional}</span>}</div>
      <h2 id="intake-question" ref={questionHeading} tabIndex={-1}>{question.text}</h2>
      {state.voice_consent && <VoiceControls recognitionState={mic.state} isListening={mic.state === 'listening'} isSupported={mic.isSupported}
        language={language} errorMessage={mic.errorMessage || readError} statusMessage={mic.statusMessage} onRecordingFile={file => { stop(); mic.useRecording(file); }} disabled={busy} isSpeakingQuestion={isSpeaking}
        onToggleRecord={() => { if (mic.state === 'listening') mic.stopListening(); else { stop(); mic.startListening(); } }}
        onReplayQuestion={canRead ? () => { if (isSpeaking) stop(); else { mic.resetTranscript(); speak(question.text, language, question.id); } } : undefined} />}
      <form className="patient-form-group" onSubmit={e => { e.preventDefault(); send(false); }}>
        <label htmlFor="answer-input" className="patient-field-label">{t.yourAnswerLabel}</label>
        <textarea id="answer-input" rows={4} value={draft} aria-describedby="intake-question" placeholder={state.voice_consent ? t.answerPlaceholder : t.typing}
          disabled={busy} onChange={e => { setDraft(e.target.value); setMode('text'); }} />
        <div className="patient-actions"><button className="patient-btn-submit" disabled={busy || recording || !draft.trim()}>{busy ? '…' : t.sendAnswerBtn}</button>
          {question.skippable && <button type="button" className="patient-btn-secondary" onClick={() => send(true)} disabled={busy || recording}>{t.skipQuestionBtn}</button>}</div>
      </form>
    </> : <><h2>{t.draftReady}</h2><button className="patient-btn-submit" onClick={onProceedToReview}>{t.reviewNow}</button></>)}
  </section>;
}
