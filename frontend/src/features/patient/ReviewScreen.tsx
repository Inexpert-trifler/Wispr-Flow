import React from 'react';
import { IntakeState, Brief } from './types';

export interface ReviewScreenProps {
  state: IntakeState;
  brief?: Brief | null;
  onProceedToDone?: () => void;
}

export const ReviewScreen: React.FC<ReviewScreenProps> = ({
  state,
  brief,
  onProceedToDone,
}) => {
  return (
    <div className="patient-container" role="main">
      <header className="patient-header">
        <div className="patient-brand">
          <span className="brand-logo" aria-hidden="true">🩺</span>
          <div>
            <h1 className="patient-title">Review Consultation Brief</h1>
            <p className="patient-subtitle">
              Appointment: <code>{state.token_hint}</code>
            </p>
          </div>
        </div>
      </header>

      <div className="patient-review-card">
        <h2>Consultation Summary / सारांश</h2>
        <p className="review-intro">
          Please check the summary below before sharing with the doctor. You will be able to edit and confirm each item (wired in S-03 & S-04).
        </p>

        <div className="summary-preview-box">
          <p>{brief?.patient_summary || 'Draft brief will appear here once intake questions are completed.'}</p>
        </div>

        <div className="review-actions">
          {onProceedToDone && (
            <button type="button" className="patient-btn-submit" onClick={onProceedToDone}>
              Proceed to Confirmation / सहमति दें →
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
