import React, { useEffect, useState } from 'react';
import type { IntakeState } from './types';
import { defaultPatientClient, PatientApiClient } from './api';
import { LOCALES } from './locales.ts';
import { UrgentNotice } from './components/UrgentNotice';

export interface DoneScreenProps {
  state: IntakeState; apiClient?: PatientApiClient;
  onStateChange?: (next: IntakeState) => void; onStartNew?: () => void;
}

export function DoneScreen({ state, apiClient = defaultPatientClient, onStateChange, onStartNew }: DoneScreenProps) {
  const t = LOCALES[state.language];
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const shared = state.status === 'SHARED';
  const withdrawn = state.status === 'WITHDRAWN';
  useEffect(() => {
    let current = true;
    async function refresh() {
      if (document.visibilityState !== 'visible') return;
      try {
        const latest = await apiClient.getActiveSession();
        if (current && latest && latest.status !== state.status) onStateChange?.(latest);
      } catch { /* Retain the last confirmed state. */ }
    }
    if (shared) { void refresh(); window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', refresh); }
    return () => { current = false; window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [apiClient, shared, state.status, onStateChange]);

  async function update(action: 'withdraw' | 'logout') {
    setBusy(true); setError('');
    try {
      if (action === 'logout') { await apiClient.logout(); onStartNew?.(); }
      else { const result = await apiClient.withdrawBrief(); onStateChange?.({ ...state, status: result.status }); setConfirming(false); }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to update this visit.');
      if (action === 'withdraw') {
        try { const latest = await apiClient.getActiveSession(); if (latest) onStateChange?.(latest); } catch { /* Show the original failure. */ }
      }
    } finally { setBusy(false); }
  }

  return <section className="patient-container patient-work-card" lang={state.language === 'mixed' ? 'en-IN' : state.language}>
    <UrgentNotice state={state} />
    <div className="patient-card-heading">
      <p className="patient-kicker">{t.tokenLabel} · {state.token_hint}</p>
      <h2>{withdrawn ? t.withdrawnTitle : shared ? t.sharedSuccessTitle : t.reviewed}</h2>
      <p>{withdrawn ? t.withdrawnDesc : t.sharedSuccessDesc}</p>
    </div>
    {error && <p className="patient-error-banner" role="alert">{error}</p>}
    {shared && (confirming ? <div className="patient-note">
      <strong>{t.withdrawPrompt}</strong>
      <div className="patient-actions"><button className="patient-btn-secondary patient-danger" disabled={busy} onClick={() => update('withdraw')}>{t.withdrawBtn}</button>
        <button className="patient-btn-secondary" disabled={busy} onClick={() => setConfirming(false)}>{t.keepSharing}</button></div>
    </div> : <button className="patient-link-button" disabled={busy} onClick={() => setConfirming(true)}>{t.withdrawBtn}</button>)}
    {onStartNew && <button className="patient-btn-submit" disabled={busy} onClick={() => update('logout')}>{t.endSession}</button>}
  </section>;
}
