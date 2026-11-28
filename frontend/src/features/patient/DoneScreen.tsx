import React from 'react';
import { IntakeState } from './types';

export interface DoneScreenProps {
  state: IntakeState;
  onStartNew?: () => void;
}

export const DoneScreen: React.FC<DoneScreenProps> = ({
  state,
  onStartNew,
}) => {
  return (
    <div className="patient-container" role="main">
      <header className="patient-header">
        <div className="patient-brand">
          <span className="brand-logo" aria-hidden="true">🩺</span>
          <div>
            <h1 className="patient-title">Brief Submitted</h1>
            <p className="patient-subtitle">Status: {state.status}</p>
          </div>
        </div>
      </header>

      <div className="patient-done-card">
        <div className="success-icon" aria-hidden="true">✅</div>
        <h2>Your Brief Has Been Shared / सारांश साझा किया गया</h2>
        <p className="done-instruction">
          Please proceed to the doctor consultation room or waiting area with your token:
        </p>
        <div className="token-display-box">
          <code>{state.token_hint}</code>
        </div>
        <p className="done-note">
          Your doctor will review your symptom brief before your examination.
        </p>

        {onStartNew && (
          <div className="done-actions">
            <button type="button" className="patient-btn-secondary" onClick={onStartNew}>
              Return to Home / मुख्य पृष्ठ
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
