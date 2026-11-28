import React from 'react';
import { IntakeState } from './types';

export interface IntakeScreenProps {
  state: IntakeState;
  onUpdateState?: (newState: IntakeState) => void;
  onProceedToReview?: () => void;
}

export const IntakeScreen: React.FC<IntakeScreenProps> = ({
  state,
  onProceedToReview,
}) => {
  return (
    <div className="patient-container" role="main">
      <header className="patient-header">
        <div className="patient-brand">
          <span className="brand-logo" aria-hidden="true">🩺</span>
          <div>
            <h1 className="patient-title">MediBrief Intake</h1>
            <p className="patient-subtitle">
              Token: <code>{state.token_hint}</code> | Revision: {state.revision}
            </p>
          </div>
        </div>
      </header>

      {/* Urgent Warning Banner if Flagged */}
      {state.urgent.flagged && (
        <div className="patient-urgent-alert" role="alert">
          <strong>⚠️ Immediate Attention Recommended / तत्काल ध्यान दें</strong>
          <p>{state.urgent.message || 'Please alert clinic staff or visit emergency immediately.'}</p>
        </div>
      )}

      {/* Main Question Display */}
      <div className="patient-intake-card">
        <div className="question-header">
          <span className="question-badge">Current Question</span>
        </div>
        <h2 className="current-question-text">
          {state.question ? state.question.text : 'Intake complete. You can now review your summary.'}
        </h2>

        {/* Input Placeholders (wired in S-02) */}
        <div className="patient-controls-placeholder">
          <p className="placeholder-info">
            Voice controls and push-to-talk speech recognition are prepared for S-02.
          </p>
          <div className="intake-actions">
            {onProceedToReview && (
              <button type="button" className="patient-btn-submit" onClick={onProceedToReview}>
                Proceed to Review / समीक्षा देखें →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
