import React, { useEffect, useState } from 'react';
import { IntakeState, Language } from './types';
import { defaultPatientClient, PatientApiClient } from './api';
import { LOCALES } from './locales.ts';
import { LanguageSelector } from './components/LanguageSelector';
import { SyntheticNotice } from './components/SyntheticNotice';
import { ConsentControls } from './components/ConsentControls';

export interface OnboardingProps {
  apiClient?: PatientApiClient;
  initialToken?: string;
  onSessionClaimed: (state: IntakeState) => void;
}

export function Onboarding({ apiClient = defaultPatientClient, initialToken, onSessionClaimed }: OnboardingProps) {
  const [token, setToken] = useState(() => initialToken || new URLSearchParams(window.location.search).get('token')?.trim() || '');
  const [language, setLanguage] = useState<Language>('en-IN');
  const [notice, setNotice] = useState(false);
  const [voice, setVoice] = useState(false);
  const [alert, setAlert] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [session, setSession] = useState<IntakeState | null>(null);
  const [error, setError] = useState('');
  const t = LOCALES[language];
  useEffect(() => {
    let current = true;
    apiClient.getActiveSession().then(s => { if (current) { setSession(s); if (s) setLanguage(s.language); } })
      .catch(e => { if (current) setError(e.message); }).finally(() => { if (current) setChecking(false); });
    return () => { current = false; };
  }, [apiClient]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !notice || !token.trim()) return;
    setBusy(true);
    setError('');
    try {
      const claimed = await apiClient.claimSession({ token: token.trim(), language, notice_accepted: true, voice_consent: voice, staff_alert_consent: alert });
      const url = new URL(window.location.href);
      url.searchParams.delete('token');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
      onSessionClaimed(claimed);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to start your check-in.');
    } finally { setBusy(false); }
  }

  async function endSession() {
    setBusy(true);
    try { await apiClient.logout(); setSession(null); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to end your session.'); }
    finally { setBusy(false); }
  }

  return <section className="patient-container patient-access-card" lang={language === 'mixed' ? 'en-IN' : language}>
    <div className="patient-card-heading">
      <h2>{session ? t.resumeBannerTitle : t.title}</h2>
      <p>{session ? `${t.tokenLabel} · ${session.token_hint}` : t.formIntro}</p>
    </div>
    {apiClient.isFixtureMode() && <p className="patient-note">Local fixture demonstration</p>}
    {error && <p role="alert" className="patient-error-banner">{error}</p>}
    {session ? <div className="patient-actions">
      <button className="patient-btn-submit" onClick={() => onSessionClaimed(session)} disabled={busy}>{t.resumeBtn}</button>
      <button className="patient-btn-secondary" onClick={endSession} disabled={busy}>{t.startNewBtn}</button>
    </div> : <form onSubmit={submit} className="patient-onboarding-form">
      <div className="patient-form-group">
        <label htmlFor="appointment-token" className="patient-field-label">{t.tokenLabel}</label>
        <div className="token-input-wrap">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6Z"/><path strokeDasharray="2 2" d="M15.5 7.5v9"/></svg>
          <input id="appointment-token" required value={token} onChange={e => setToken(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" placeholder={t.tokenPlaceholder} disabled={busy} aria-describedby="token-help" />
        </div>
        <small id="token-help">{t.tokenHelp}</small>
      </div>
      <LanguageSelector value={language} onChange={setLanguage} disabled={busy} />
      <SyntheticNotice language={language} checked={notice} onChange={setNotice} disabled={busy} />
      <ConsentControls language={language} voiceConsent={voice} onVoiceConsentChange={setVoice} staffAlertConsent={alert} onStaffAlertConsentChange={setAlert} disabled={busy} />
      <button type="submit" className="patient-btn-submit" disabled={checking || busy || !notice || !token.trim()}>{busy ? '…' : t.startBtn}</button>
    </form>}
  </section>;
}
