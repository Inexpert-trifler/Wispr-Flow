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
  onShareSuccess?: (newState: IntakeState) => void;
  onProceedToDone?: () => void;
}

export const ReviewScreen: React.FC<ReviewScreenProps> = ({
  state,
  apiClient = defaultPatientClient,
  onUpdateState,
  onShareSuccess,
  onProceedToDone,
}) => {
  const [brief, setBrief] = useState<Brief | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeEditingField, setActiveEditingField] = useState<Field | null>(null);

  // S-04 Two-Stage Confirmation and Sharing State
  const [confirming, setConfirming] = useState<boolean>(false);
  const [shareConsentGranted, setShareConsentGranted] = useState<boolean>(false);
  const [sharing, setSharing] = useState<boolean>(false);
  const [shareError, setShareError] = useState<string | null>(null);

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
    setShareConsentGranted(false); // Invalidate consent checkbox on edit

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
    if (onUpdateState) {
      const active = await apiClient.getActiveSession();
      if (active) onUpdateState(active);
    }
  };

  const handleUploadDocument = async (file: File) => {
    if (!brief) return;
    stopSpeaking();
    setShareConsentGranted(false);

    const key = 'doc-idemp-' + Math.random().toString(36).substring(2, 9);
    const result = await apiClient.uploadDocument({
      file,
      expected_revision: brief.revision,
      idempotency_key: key,
    });

    if (onUpdateState) onUpdateState(result.state);
    await fetchBrief();
  };

  // Step 1: Confirm current revision
  const handleConfirmRevision = async () => {
    if (!brief) return;
    setShareError(null);

    // Safety gate: Check urgent symptom acknowledgment
    if (state.urgent.flagged && !state.urgent.acknowledged) {
      setShareError('Critical symptom alert must be acknowledged before confirming.');
      return;
    }

    setConfirming(true);
    try {
      const confirmedBrief = await apiClient.confirmBrief(brief.revision);
      setBrief(confirmedBrief);
      if (onUpdateState) {
        const active = await apiClient.getActiveSession();
        if (active) onUpdateState(active);
      }
    } catch (err: any) {
      setShareError(err.message || 'Confirmation failed.');
    } finally {
      setConfirming(false);
    }
  };

  // Step 2: Consented Share with Doctor
  const handleShareWithDoctor = async () => {
    if (!brief) return;
    if (!shareConsentGranted) {
      setShareError('You must explicitly check the sharing consent checkbox.');
      return;
    }

    setSharing(true);
    setShareError(null);

    const idempotencyKey = 'share-' + brief.revision + '-' + Math.random().toString(36).substring(2, 8);

    try {
      const shareResult = await apiClient.shareBrief({
        revision: brief.revision,
        consent: true,
        idempotency_key: idempotencyKey,
      });

      // Update session state
      const updatedState: IntakeState = {
        ...state,
        status: shareResult.status,
      };

      if (onUpdateState) onUpdateState(updatedState);
      if (onShareSuccess) onShareSuccess(updatedState);
      if (onProceedToDone) onProceedToDone();
    } catch (err: any) {
      // NEVER show shared success on failed API
      setShareError(err.message || 'Failed to share brief with doctor. Please retry.');
    } finally {
      setSharing(false);
    }
  };

  const isConfirmed = brief?.confirmed_revision === brief?.revision;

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

      {/* Urgent Warning if flagged */}
      {state.urgent.flagged && (
        <div className="patient-urgent-alert" role="alert">
          <strong>⚠️ URGENT HEALTH NOTICE / आवश्यक सूचना</strong>
          <p>{state.urgent.message || 'Please contact clinic staff immediately if you have chest pain or breathlessness.'}</p>
        </div>
      )}

      {error && (
        <div className="patient-error-banner" role="alert">
          <span className="error-icon" aria-hidden="true">🚫</span>
          <p>{error}</p>
        </div>
      )}

      {/* Summary Narrative */}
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

      {/* Recorded Details & Field Corrections */}
      <div className="patient-review-card" style={{ marginTop: '1.25rem' }}>
        <h3>Recorded Details / दर्ज की गई जानकारी</h3>
        <p className="fields-intro-text">
          Review each recorded field below. Tap &quot;Edit&quot; to correct any information.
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
          disabled={loading || sharing}
        />
      </div>

      {/* S-04: Confirmation & Consented Sharing Section */}
      <div className="patient-review-card consent-sharing-card" style={{ marginTop: '1.25rem' }}>
        <h3>Confirmation & Consented Sharing / पुष्टि एवं साझाकरण</h3>

        {shareError && (
          <div className="patient-error-banner" role="alert">
            <span className="error-icon" aria-hidden="true">🚫</span>
            <p>{shareError}</p>
          </div>
        )}

        {/* Step 1: Revision Confirmation */}
        <div className="confirmation-step-box">
          <div className="step-indicator">
            <span className={`step-badge ${isConfirmed ? 'badge-confirmed' : ''}`}>
              {isConfirmed ? '✓ Confirmed' : 'Step 1'}
            </span>
            <strong>
              {isConfirmed
                ? `Revision ${brief?.revision} Confirmed / विवरण की पुष्टि हो चुकी है`
                : 'Confirm Current Details / वर्तमान विवरण की पुष्टि करें'}
            </strong>
          </div>

          {!isConfirmed ? (
            <div className="confirm-action-row">
              <p className="step-desc">
                Please verify that the recorded information above is accurate.
              </p>
              <button
                type="button"
                className="patient-btn-secondary btn-confirm-revision"
                onClick={handleConfirmRevision}
                disabled={confirming}
              >
                {confirming ? 'Confirming...' : `Confirm Revision ${brief?.revision} / विवरण की पुष्टि करें`}
              </button>
            </div>
          ) : (
            <p className="confirmed-note">
              ✅ You confirmed Revision {brief?.revision}. If you edit any field, you will need to re-confirm before sharing.
            </p>
          )}
        </div>

        {/* Step 2: Separate Consent Checkbox & Share Button */}
        <div className={`sharing-step-box ${!isConfirmed ? 'step-locked' : ''}`}>
          <div className="step-indicator">
            <span className="step-badge">Step 2</span>
            <strong>Doctor Sharing Consent / डॉक्टर से साझा करने की सहमति</strong>
          </div>

          <label className="patient-checkbox-label consent-share-checkbox">
            <input
              type="checkbox"
              checked={shareConsentGranted}
              onChange={(e) => setShareConsentGranted(e.target.checked)}
              disabled={!isConfirmed || sharing}
              id="doctor-share-consent-checkbox"
            />
            <span className="checkbox-text">
              <strong>I consent to share this consultation brief with clinic staff & my attending doctor.</strong>
              <br />
              <small className="notice-subtext">
                मैं अपने डॉक्टर और क्लिनिक स्टाफ के साथ इस सारांश को साझा करने की स्पष्ट सहमति देता/देती हूँ।
              </small>
            </span>
          </label>

          <div className="share-action-row" style={{ marginTop: '1.25rem' }}>
            <button
              type="button"
              className="patient-btn-submit btn-share-doctor"
              onClick={handleShareWithDoctor}
              disabled={!isConfirmed || !shareConsentGranted || sharing}
            >
              {sharing ? 'Sharing Brief...' : 'Share with Doctor / डॉक्टर से साझा करें →'}
            </button>
          </div>
        </div>
      </div>

      {/* Field Correction Modal */}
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
