import React, { useState, useEffect, useCallback } from 'react';
import { IntakeState, Brief, Field, FieldStatus } from '../types';
import { defaultPatientClient, PatientApiClient } from '../api';
import { useSpeechSynthesis } from '../voice/useSpeechSynthesis';
import { DocumentUploader } from './components/DocumentUploader';
import { FieldCorrectionModal } from './components/FieldCorrectionModal';

export interface ReviewScreenProps {
  state: IntakeState;
  apiClient?: PatientApiClient;
  onUpdateState?: (newState: IntakeState) => void;
  onProceedToDone?: () => void;
}

export const ReviewScreen: React.FC<ReviewScreenProps> = ({
  state,
  apiClient = defaultPatientClient,
  onUpdateState,
  onProceedToDone,
}) => {
  const [brief, setBrief] = useState<Brief | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeEditingField, setActiveEditingField] = useState<Field | null>(null);

  // Speech synthesis readback
  const { isSpeaking, speak, stop: stopSpeaking, isSupported: isTtsSupported } = useSpeechSynthesis();

  const fetchBrief = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.getBrief();
      setBrief(data);
    } catch (err: any) {
      setError(err.message || 'Failed to generate consultation brief.');
    } finally {
      setLoading(false);
    }
  }, [apiClient]);

  useEffect(() => {
    fetchBrief();
    return () => {
      stopSpeaking();
    };
  }, [fetchBrief, stopSpeaking]);

  const handleReadSummary = () => {
    if (!brief) return;
    if (isSpeaking) {
      stopSpeaking();
    } else {
      speak(brief.patient_summary, state.language);
    }
  };

  const handleSaveCorrection = async (
    fieldKey: string,
    newValue: string | null,
    fieldStatus: FieldStatus,
    inputMode: 'voice' | 'text'
  ) => {
    if (!brief) return;
    stopSpeaking();

    const reqId = 'corr-' + Math.random().toString(36).substring(2, 9);
    const updatedBrief = await apiClient.submitCorrection({
      field_key: fieldKey,
      value: newValue,
      status: fieldStatus,
      input_mode: inputMode,
      expected_revision: brief.revision,
      client_request_id: reqId,
    });

    setBrief(updatedBrief);
    // Refresh parent state if callback provided
    if (onUpdateState) {
      const active = await apiClient.getActiveSession();
      if (active) onUpdateState(active);
    }
  };

  const handleUploadDocument = async (file: File) => {
    if (!brief) return;
    stopSpeaking();

    const key = 'doc-idemp-' + Math.random().toString(36).substring(2, 9);
    const result = await apiClient.uploadDocument({
      file,
      expected_revision: brief.revision,
      idempotency_key: key,
    });

    if (onUpdateState) onUpdateState(result.state);
    await fetchBrief();
  };

  if (loading && !brief) {
    return (
      <div className="patient-container loading-container" role="status">
        <div className="spinner" />
        <p>Generating consultation summary...</p>
      </div>
    );
  }

  return (
    <div className="patient-container" role="main">
      <header className="patient-header">
        <div className="patient-brand">
          <span className="brand-logo" aria-hidden="true">🩺</span>
          <div>
            <h1 className="patient-title">Review Consultation Brief</h1>
            <p className="patient-subtitle">
              Appointment: <code>{state.token_hint}</code> | Revision: {brief?.revision ?? state.revision}
            </p>
          </div>
        </div>
      </header>

      {error && (
        <div className="patient-error-banner" role="alert">
          <span className="error-icon" aria-hidden="true">🚫</span>
          <p>{error}</p>
        </div>
      )}

      {/* Narrative Summary Box with Speech Readback */}
      <div className="patient-review-card">
        <div className="summary-card-header">
          <h2>Summary Narrative / सारांश</h2>
          {isTtsSupported && (
            <button
              type="button"
              className={`btn-tts-read ${isSpeaking ? 'speaking' : ''}`}
              onClick={handleReadSummary}
              aria-label={isSpeaking ? 'Stop speech' : 'Read summary aloud'}
            >
              <span aria-hidden="true">{isSpeaking ? '🔊' : '🔈'}</span>
              <span>{isSpeaking ? 'Stop Reading' : 'Listen Summary / सारांश सुनें'}</span>
            </button>
          )}
        </div>

        <div className="summary-preview-box">
          <p>{brief?.patient_summary}</p>
        </div>

        {/* Missing Fields List */}
        {brief && brief.missing_fields.length > 0 && (
          <div className="missing-fields-warning">
            <span className="warning-badge" aria-hidden="true">ℹ️</span>
            <div>
              <strong>Missing / Unspecified Information:</strong>
              <p>
                The following areas were not fully noted:{' '}
                {brief.missing_fields.map((f) => f.replace(/_/g, ' ')).join(', ')}.
                You can add or update them below if relevant.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Field Level Detail & Corrections */}
      <div className="patient-review-card" style={{ marginTop: '1.25rem' }}>
        <h3>Recorded Details / दर्ज की गई जानकारी</h3>
        <p className="fields-intro-text">
          Review each recorded field below. Tap &quot;Edit&quot; to correct any information by speaking or typing.
        </p>

        <ul className="patient-fields-list">
          {brief?.fields.map((f) => {
            const isKnown = f.status === 'known';
            return (
              <li key={f.key} className="patient-field-item">
                <div className="field-info">
                  <div className="field-title-row">
                    <strong className="field-key-name">{f.key.replace(/_/g, ' ').toUpperCase()}</strong>
                    <span className={`status-pill status-${f.status}`}>{f.status}</span>
                    <span className="source-pill">{f.source}</span>
                  </div>
                  <div className="field-value-text">
                    {isKnown && f.value ? f.value : <em>Not reported / unknown</em>}
                  </div>
                  {f.evidence && (
                    <div className="field-evidence-quote">
                      <small>Source excerpt: &quot;{f.evidence.excerpt}&quot;</small>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="btn-field-edit"
                  onClick={() => setActiveEditingField(f)}
                  aria-label={`Edit ${f.key}`}
                >
                  ✏️ Edit / ठीक करें
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Document Attachments */}
      <div className="patient-review-card" style={{ marginTop: '1.25rem' }}>
        <DocumentUploader
          documents={state.documents}
          onUpload={handleUploadDocument}
          disabled={loading}
        />
      </div>

      {/* Action to proceed to Final Consent & Confirmation */}
      <div className="review-actions" style={{ marginTop: '1.5rem' }}>
        {onProceedToDone && (
          <button type="button" className="patient-btn-submit" onClick={onProceedToDone}>
            Proceed to Confirmation & Share / पुष्टि व सहमति दें →
          </button>
        )}
      </div>

      {/* Correction Modal */}
      {activeEditingField && (
        <FieldCorrectionModal
          field={activeEditingField}
          language={state.language}
          onSave={handleSaveCorrection}
          onClose={() => setActiveEditingField(null)}
        />
      )}
    </div>
  );
};
