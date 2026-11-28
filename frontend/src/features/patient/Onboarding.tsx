import React, { useState, useEffect } from 'react';
import { Language, IntakeState } from './types';
import { defaultPatientClient, PatientApiClient } from './api';
import { LanguageSelector } from './components/LanguageSelector';
import { SyntheticNotice } from './components/SyntheticNotice';
import { ConsentControls } from './components/ConsentControls';

export interface OnboardingProps {
  apiClient?: PatientApiClient;
  initialToken?: string;
  onSessionClaimed: (state: IntakeState) => void;
}

export const Onboarding: React.FC<OnboardingProps> = ({
  apiClient = defaultPatientClient,
  initialToken = '',
  onSessionClaimed,
}) => {
  // Query param parsing for ?token=... (e.g. from clinic QR codes)
  const [token, setToken] = useState<string>(initialToken);
  const [language, setLanguage] = useState<Language>('en-IN');
  const [noticeAccepted, setNoticeAccepted] = useState<boolean>(false);
  const [voiceConsent, setVoiceConsent] = useState<boolean>(true);
  const [staffAlertConsent, setStaffAlertConsent] = useState<boolean>(true);

  // Status & loading states
  const [loading, setLoading] = useState<boolean>(false);
  const [checkingSession, setCheckingSession] = useState<boolean>(true);
  const [existingSession, setExistingSession] = useState<IntakeState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fixtureMode, setFixtureMode] = useState<boolean>(apiClient.isFixtureMode());

  // Check URL query parameters and active sessions on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const queryToken = params.get('token');
      if (queryToken && !token) {
        setToken(queryToken.trim());
      }
    }

    // Attempt to resume existing active session if available
    let isMounted = true;
    apiClient
      .getActiveSession()
      .then((session) => {
        if (isMounted && session) {
          setExistingSession(session);
        }
      })
      .catch(() => {
        // No active session or backend offline
      })
      .finally(() => {
        if (isMounted) setCheckingSession(false);
      });

    return () => {
      isMounted = false;
    };
  }, [apiClient]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanToken = token.trim();
    if (!cleanToken) {
      setError('Please enter your appointment token from hospital staff.');
      return;
    }

    if (!noticeAccepted) {
      setError('You must read and accept the synthetic prototype safety notice to proceed.');
      return;
    }

    setLoading(true);
    try {
      apiClient.setFixtureMode(fixtureMode);
      const intakeState = await apiClient.claimSession({
        token: cleanToken,
        language,
        notice_accepted: true,
        voice_consent: voiceConsent,
        staff_alert_consent: staffAlertConsent,
      });

      // Clear token from browser URL without page reload for patient privacy
      if (typeof window !== 'undefined' && window.history && window.history.replaceState) {
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);
      }

      onSessionClaimed(intakeState);
    } catch (err: any) {
      setError(err.message || 'Unable to claim appointment token. Please check the code or contact staff.');
    } finally {
      setLoading(false);
    }
  };

  const handleResume = () => {
    if (existingSession) {
      onSessionClaimed(existingSession);
    }
  };

  const handleStartNew = async () => {
    await apiClient.logout().catch(() => {});
    setExistingSession(null);
  };

  if (checkingSession) {
    return (
      <div className="patient-container loading-container" role="status" aria-live="polite">
        <div className="spinner" />
        <p>Checking active consultation session...</p>
      </div>
    );
  }

  return (
    <div className="patient-container">
      {/* Header */}
      <header className="patient-header">
        <div className="patient-brand">
          <span className="brand-logo" aria-hidden="true">🩺</span>
          <div>
            <h1 className="patient-title">MediBrief AI</h1>
            <p className="patient-subtitle">Voice-first Pre-Consultation Assistant</p>
          </div>
        </div>

        {/* Demo / Fixture Mode Indicator & Switch */}
        <div className="fixture-badge-wrapper">
          <span className={`fixture-badge ${fixtureMode ? 'badge-demo' : 'badge-live'}`}>
            {fixtureMode ? '🛠️ DEMO FIXTURE MODE' : '🟢 LIVE API MODE'}
          </span>
          <button
            type="button"
            className="text-toggle-btn"
            onClick={() => {
              const next = !fixtureMode;
              setFixtureMode(next);
              apiClient.setFixtureMode(next);
            }}
          >
            Switch to {fixtureMode ? 'Live API' : 'Fixture Mode'}
          </button>
        </div>
      </header>

      {/* Existing Session Resume Alert */}
      {existingSession && (
        <div className="patient-resume-banner" role="alert">
          <div>
            <strong>Active Session Found / सक्रिय सत्र उपलब्ध है</strong>
            <p>
              Appointment Token: <code>{existingSession.token_hint}</code> | Status: {existingSession.status}
            </p>
          </div>
          <div className="resume-actions">
            <button type="button" className="btn-primary-small" onClick={handleResume}>
              Resume Intake / जारी रखें
            </button>
            <button type="button" className="btn-secondary-small" onClick={handleStartNew}>
              Start New / नया शुरू करें
            </button>
          </div>
        </div>
      )}

      {/* Onboarding Form */}
      <form className="patient-onboarding-form" onSubmit={handleSubmit} noValidate>
        {/* Error Alert */}
        {error && (
          <div className="patient-error-banner" role="alert">
            <span className="error-icon" aria-hidden="true">🚫</span>
            <div className="error-content">
              <strong>Error / त्रुटि</strong>
              <p>{error}</p>
            </div>
          </div>
        )}

        {/* Token Input */}
        <div className="patient-form-group">
          <label htmlFor="appointment-token" className="patient-field-label">
            Appointment Token / अपॉइंटमेंट टोकन <span className="required-star">*</span>
          </label>
          <input
            id="appointment-token"
            type="text"
            className="patient-text-input"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="e.g. DEMO-1234 or paste staff token"
            autoComplete="off"
            disabled={loading}
            required
            aria-describedby="token-help"
          />
          <span id="token-help" className="field-help-text">
            Received from reception staff or scanned from your clinic QR code.
          </span>
        </div>

        {/* Language Selection */}
        <LanguageSelector value={language} onChange={setLanguage} disabled={loading} />

        {/* Synthetic Safety Notice */}
        <SyntheticNotice
          checked={noticeAccepted}
          onChange={setNoticeAccepted}
          disabled={loading}
        />

        {/* Optional Consents */}
        <ConsentControls
          voiceConsent={voiceConsent}
          onVoiceConsentChange={setVoiceConsent}
          staffAlertConsent={staffAlertConsent}
          onStaffAlertConsentChange={setStaffAlertConsent}
          disabled={loading}
        />

        {/* Action Button */}
        <div className="patient-actions">
          <button
            type="submit"
            className="patient-btn-submit"
            disabled={loading || !noticeAccepted || !token.trim()}
          >
            {loading ? 'Validating Token...' : 'Start Consultation / परामर्श शुरू करें →'}
          </button>
        </div>
      </form>
    </div>
  );
};
