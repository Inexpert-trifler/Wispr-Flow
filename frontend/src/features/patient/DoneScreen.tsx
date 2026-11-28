import React, { useState } from 'react';
import { IntakeState } from './types';
import { defaultPatientClient, PatientApiClient } from './api';

export interface DoneScreenProps {
  state: IntakeState;
  apiClient?: PatientApiClient;
  onStateChange?: (newState: IntakeState) => void;
  onStartNew?: () => void;
}

export const DoneScreen: React.FC<DoneScreenProps> = ({
  state,
  apiClient = defaultPatientClient,
  onStateChange,
  onStartNew,
}) => {
  const [withdrawing, setWithdrawing] = useState<boolean>(false);
  const [showWithdrawConfirm, setShowWithdrawConfirm] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const isShared = state.status === 'SHARED';
  const isWithdrawn = state.status === 'WITHDRAWN';

  const handleWithdraw = async () => {
    setError(null);
    setWithdrawing(true);
    try {
      await apiClient.withdrawBrief();
      const updated: IntakeState = {
        ...state,
        status: 'WITHDRAWN',
      };
      if (onStateChange) onStateChange(updated);
      setShowWithdrawConfirm(false);
    } catch (err: any) {
      setError(err.message || 'Failed to withdraw consultation brief.');
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <div className="patient-container" role="main">
      <header className="patient-header">
        <div className="patient-brand">
          <span className="brand-logo" aria-hidden="true">🩺</span>
          <div>
            <h1 className="patient-title">MediBrief AI</h1>
            <p className="patient-subtitle">Appointment: <code>{state.token_hint}</code></p>
          </div>
        </div>
      </header>

      {/* Persistent Urgent Symptom Reminder */}
      {state.urgent.flagged && (
        <div className="patient-urgent-alert" role="alert">
          <div className="urgent-header">
            <span className="urgent-icon" aria-hidden="true">🚨</span>
            <strong>URGENT NOTICE / आवश्यक सूचना</strong>
          </div>
          <p>
            {state.urgent.message ||
              'Severe symptoms were reported. Please notify emergency staff or reception immediately.'}
          </p>
        </div>
      )}

      {error && (
        <div className="patient-error-banner" role="alert">
          <span className="error-icon" aria-hidden="true">🚫</span>
          <p>{error}</p>
        </div>
      )}

      {/* Shared State Card */}
      {isShared && (
        <div className="patient-done-card" role="region" aria-label="Shared Consultation Status">
          <div className="success-icon" aria-hidden="true">✅</div>
          <h2 className="done-title">Brief Shared with Doctor / सारांश साझा किया गया</h2>
          <p className="done-instruction">
            Your pre-consultation summary has been securely transmitted to your attending clinician.
            Please present this token at the reception or consultation desk:
          </p>

          <div className="token-display-box" aria-label="Appointment Token">
            <code>{state.token_hint}</code>
          </div>

          <div className="done-status-pill-row">
            <span className="status-pill status-known">STATUS: SHARED</span>
            <span className="source-pill">Revision {state.revision}</span>
          </div>

          <p className="done-disclaimer-note">
            <em>
              Note: The doctor has not yet examined you. A licensed physician will review your details during your consultation.
            </em>
          </p>

          {/* Withdrawal action before doctor verification */}
          <div className="withdraw-section">
            {!showWithdrawConfirm ? (
              <button
                type="button"
                className="btn-withdraw-link"
                onClick={() => setShowWithdrawConfirm(true)}
              >
                Withdraw Shared Brief / साझाकरण वापस लें
              </button>
            ) : (
              <div className="withdraw-confirm-box" role="alert">
                <p>
                  <strong>Are you sure you want to withdraw your brief?</strong>
                  <br />
                  <small>Your doctor will no longer be able to access or view this consultation summary.</small>
                </p>
                <div className="withdraw-actions">
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={handleWithdraw}
                    disabled={withdrawing}
                  >
                    {withdrawing ? 'Withdrawing...' : 'Yes, Withdraw / हाँ, वापस लें'}
                  </button>
                  <button
                    type="button"
                    className="patient-btn-secondary"
                    onClick={() => setShowWithdrawConfirm(false)}
                    disabled={withdrawing}
                  >
                    Keep Shared / रहने दें
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Withdrawn State Card */}
      {isWithdrawn && (
        <div className="patient-done-card withdrawn-card" role="region" aria-label="Withdrawn Consultation Status">
          <div className="withdraw-icon" aria-hidden="true">🛑</div>
          <h2>Brief Withdrawn / साझाकरण रद्द किया गया</h2>
          <p className="withdrawn-text">
            Your consultation brief has been successfully revoked. Clinic staff and doctors can no longer view or access your recorded summary.
          </p>
          <div className="token-display-box" style={{ opacity: 0.6 }}>
            <code>{state.token_hint}</code>
          </div>

          {onStartNew && (
            <div className="done-actions" style={{ marginTop: '1.5rem' }}>
              <button type="button" className="patient-btn-submit" onClick={onStartNew}>
                Start New Consultation / नया सत्र शुरू करें
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
