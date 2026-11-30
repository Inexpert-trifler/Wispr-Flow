import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { Brief, Field, FieldStatus, IntakeState } from './types';
import { defaultPatientClient, PatientApiClient } from './api';
import { fieldLabel, LOCALES } from './locales.ts';
import { useSpeechSynthesis } from './voice/useSpeechSynthesis';
import { DocumentUploader } from './components/DocumentUploader';
import { FieldCorrectionModal } from './components/FieldCorrectionModal';
import { UrgentNotice } from './components/UrgentNotice';

export interface ReviewScreenProps {
  state: IntakeState; apiClient?: PatientApiClient;
  onUpdateState?: (next: IntakeState) => void;
  onShareSuccess?: (next: IntakeState) => void;
  onProceedToDone?: () => void;
}

export function ReviewScreen({ state, apiClient = defaultPatientClient, onUpdateState, onShareSuccess, onProceedToDone }: ReviewScreenProps) {
  const t = LOCALES[state.language];
  const [brief, setBrief] = useState<Brief | null>(null);
  const [editing, setEditing] = useState<Field | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [consentedRevision, setConsentedRevision] = useState<number | null>(null);
  const lastCorrection = useRef({ signature: '', id: '' });
  const lastUpload = useRef({ signature: '', id: '' });
  const generation = useRef(0);
  const speech = useSpeechSynthesis();
  const pendingAlert = state.urgent.flagged && !state.urgent.acknowledged;
  const confirmed = Boolean(brief && brief.confirmed_revision === brief.revision);

  const load = useCallback(async () => {
    const request = ++generation.current;
    setError(''); setBusy(true); setConsentedRevision(null);
    try {
      const latest = await apiClient.getBrief();
      if (generation.current === request) setBrief(latest);
    } catch (e) {
      if (generation.current === request) { setBrief(null); setError(e instanceof Error ? e.message : 'Unable to load the brief.'); }
    } finally { if (generation.current === request) setBusy(false); }
  }, [apiClient]);
  useEffect(() => { void load(); return () => { generation.current++; }; }, [load]);

  async function refreshSession() {
    const session = await apiClient.getActiveSession();
    if (!session) throw new Error('This session has ended. Refresh the page to start again.');
    onUpdateState?.(session);
    return session;
  }
  async function act(action: () => Promise<void>) {
    setError(''); setBusy(true); speech.stop();
    try { await action(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to save your changes.'); }
    finally { setBusy(false); }
  }
  async function correct(key: string, value: string | null, status: FieldStatus, input_mode: 'text' | 'voice') {
    if (!brief) throw new Error('Reload the current brief before editing.');
    setConsentedRevision(null);
    const signature = JSON.stringify([brief.revision, key, value, status, input_mode]);
    if (signature !== lastCorrection.current.signature) lastCorrection.current = { signature, id: crypto.randomUUID() };
    const updated = await apiClient.submitCorrection({ field_key: key, value, status, input_mode, expected_revision: brief.revision, client_request_id: lastCorrection.current.id });
    setBrief(updated);
    try { await refreshSession(); } catch (e) { setBrief(null); setError(e instanceof Error ? e.message : 'Refresh the updated visit.'); }
  }

  async function upload(file: File) {
    if (!brief) throw new Error('Reload the current brief before attaching a file.');
    setConsentedRevision(null); setBusy(true); speech.stop();
    const signature = JSON.stringify([brief.revision, file.name, file.size, file.lastModified]);
    if (lastUpload.current.signature !== signature) lastUpload.current = { signature, id: crypto.randomUUID() };
    try {
      const result = await apiClient.uploadDocument({ file, expected_revision: brief.revision, idempotency_key: lastUpload.current.id });
      onUpdateState?.(result.state); await load();
    } finally { setBusy(false); }
  }
  async function share() {
    if (!brief || !confirmed || consentedRevision !== brief.revision || pendingAlert) return;
    const result = await apiClient.shareBrief({ revision: brief.revision, consent: true, idempotency_key: 'share-' + state.appointment_id + '-' + brief.revision });
    const updated = { ...state, status: result.status, revision: result.shared_revision };
    onUpdateState?.(updated); onShareSuccess?.(updated); onProceedToDone?.();
  }

  return <section className="patient-container patient-work-card" lang={state.language === 'mixed' ? 'en-IN' : state.language}>
    <div className="patient-card-heading"><h2>{t.summaryTitle}</h2><p>{t.tokenLabel} · {state.token_hint}{brief && <> · {t.revision} {brief.revision}</>}</p></div>
    <UrgentNotice state={state} busy={busy} onAcknowledge={() => act(async () => { onUpdateState?.(await apiClient.acknowledgeUrgent(state.revision)); })} />
    {speech.error && <p className="patient-error-banner" role="alert">{speech.error}</p>}
    {error && <div role="alert" className="patient-error-banner"><p>{error}</p><button className="patient-link-button" disabled={busy} onClick={() => act(async () => { await refreshSession(); await load(); })}>{t.reload}</button></div>}
    {!brief && busy && <p role="status">Loading your brief…</p>}
    {brief && <>
      <div className="summary-preview-box"><p>{brief.patient_summary}</p>
        {state.voice_consent && speech.isSupported && <button type="button" className="patient-link-button" onClick={() => speech.isSpeaking ? speech.stop() : speech.speak(brief.patient_summary, state.language)}>{speech.isSpeaking ? t.stopReading : t.listenSummary}</button>}
      </div>
      <section className="patient-review-section">
        <h3>{t.recordedDetailsTitle}</h3>
        {brief.missing_fields.length > 0 && <p className="patient-note"><strong>{t.missing}</strong> · {brief.missing_fields.map(key => fieldLabel(key, state.language)).join(', ')}</p>}
        <ul className="patient-fields-list">{brief.fields.map(f => <li key={f.key}>
          <div><h4>{fieldLabel(f.key, state.language)}</h4><p>{f.value || t.noValue}</p>
            <small>{t[f.status]} · {f.source === 'document_extracted' ? t.recordedByDoc : t.recordedByPatient}</small>
            {f.evidence && <blockquote>“{f.evidence.excerpt}”</blockquote>}
          </div>
          <button type="button" className="patient-link-button" disabled={busy || pendingAlert} aria-label={t.editFieldBtn + ' ' + fieldLabel(f.key, state.language)} onClick={() => { speech.stop(); setEditing(f); }}>{t.editFieldBtn}</button>
        </li>)}</ul>
      </section>
      <DocumentUploader documents={state.documents} disabled={busy || pendingAlert} onUpload={upload} language={state.language}
        onExtract={apiClient.isFixtureMode() ? undefined : async id => {
          setBusy(true);
          try { const result = await apiClient.extractDocument(id); await refreshSession(); return result; }
          finally { setBusy(false); }
        }} />
      <section className="patient-review-section"><h3>{t.confirmShare}</h3><p>{t.consentHelp}</p>
        {confirmed ? <p role="status" className="patient-confirmed">{t.confirmed} · {t.revision} {brief.revision}</p> :
          <button className="patient-btn-secondary" disabled={busy || pendingAlert} onClick={() => act(async () => {
            const latest = await apiClient.confirmBrief(brief.revision); setBrief(latest); onUpdateState?.({ ...state, status: 'CONFIRMED', revision: latest.revision });
          })}>{t.confirmRevisionBtn}</button>}
        <label className="patient-check"><input type="checkbox" checked={consentedRevision === brief.revision} disabled={!confirmed || busy || pendingAlert}
          onChange={e => setConsentedRevision(e.target.checked ? brief.revision : null)} /><span>{t.shareConsentLabel}</span></label>
        <button className="patient-btn-submit" disabled={busy || !confirmed || pendingAlert || consentedRevision !== brief.revision} onClick={() => act(share)}>{t.shareWithDoctorBtn}</button>
      </section>
    </>}
    {editing && <FieldCorrectionModal field={editing} language={state.language} voiceEnabled={state.voice_consent} onSave={correct} onClose={() => setEditing(null)} />}
  </section>;
}
