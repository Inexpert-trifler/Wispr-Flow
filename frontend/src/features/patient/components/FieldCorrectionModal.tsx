import React, { useEffect, useRef, useState } from 'react';
import type { Field, FieldStatus, Language } from '../types';
import { LOCALES, fieldLabel } from '../locales.ts';
import { useSpeechRecognition } from '../voice/useSpeechRecognition';

interface FieldCorrectionModalProps {
  field: Field; language: Language; voiceEnabled?: boolean;
  onSave: (key: string, value: string | null, status: FieldStatus, mode: 'voice' | 'text') => Promise<void>;
  onClose: () => void;
}

export function FieldCorrectionModal({ field, language, voiceEnabled, onSave, onClose }: FieldCorrectionModalProps) {
  const t = LOCALES[language];
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState(field.value || '');
  const [status, setStatus] = useState<FieldStatus>(field.status);
  const [mode, setMode] = useState<'voice' | 'text'>('text');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const mic = useSpeechRecognition({ lang: language, onFinalTranscript: chunk => { setValue(v => [v, chunk].filter(Boolean).join(' ')); setMode('voice'); } });
  const recording = mic.state === 'listening' || mic.state === 'processing';
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving || recording || (status !== 'unknown' && !value.trim())) return;
    setSaving(true); setError('');
    try { await onSave(field.key, status === 'unknown' ? null : value.trim(), status, mode); onClose(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to save this change.'); }
    finally { setSaving(false); }
  }
  return <dialog className="patient-dialog" ref={dialog} aria-labelledby="edit-title" onCancel={e => { e.preventDefault(); if (!saving) onClose(); }}>
    <form className="patient-form-group" onSubmit={submit}>
      <h2 id="edit-title">{fieldLabel(field.key, language)}</h2>
      <p>{t.correctionNote}</p>
      <label className="patient-field-label" htmlFor="certainty">{t.certainty}</label>
      <select id="certainty" value={status} disabled={saving || recording} onChange={e => setStatus(e.target.value as FieldStatus)}>
        <option value="known">{t.known}</option><option value="uncertain">{t.uncertain}</option><option value="unknown">{t.unknown}</option>
      </select>
      {status !== 'unknown' && <>
        <label className="patient-field-label" htmlFor="field-edit-input">{t.yourAnswerLabel}</label>
        <textarea id="field-edit-input" rows={3} required disabled={saving} value={value} onChange={e => { setValue(e.target.value); setMode('text'); }} />
        {voiceEnabled && mic.isSupported && <button type="button" className="patient-btn-secondary" disabled={saving || mic.state === 'processing'} onClick={() => recording ? mic.stopListening() : mic.startListening()}>{recording ? t.micListening : t.micTapToSpeak}</button>}
        {recording && <small role="status">{mic.statusMessage}</small>}
      </>}
      {(error || mic.errorMessage) && <p className="patient-error-banner" role="alert">{error || mic.errorMessage}</p>}
      <div className="patient-actions">
        <button className="patient-btn-submit" disabled={saving || recording || (status !== 'unknown' && !value.trim())}>{t.save}</button>
        <button className="patient-btn-secondary" type="button" onClick={onClose} disabled={saving}>{t.cancel}</button>
      </div>
    </form>
  </dialog>;
}
