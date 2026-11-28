import React, { useState, useEffect, useCallback, useRef } from 'react';
import { IntakeState } from './types';
import { defaultPatientClient, PatientApiClient } from './api';
import { useSpeechRecognition } from './voice/useSpeechRecognition';
import { useSpeechSynthesis } from './voice/useSpeechSynthesis';
import { VoiceControls } from './components/VoiceControls';

export interface IntakeScreenProps {
  state: IntakeState;
  apiClient?: PatientApiClient;
  onUpdateState: (newState: IntakeState) => void;
  onProceedToReview?: () => void;
}

export const IntakeScreen: React.FC<IntakeScreenProps> = ({
  state,
  apiClient = defaultPatientClient,
  onUpdateState,
  onProceedToReview,
}) => {
  const [inputText, setInputText] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastInputMode, setLastInputMode] = useState<'voice' | 'text'>('text');

  // Prevent duplicate submits via request ID
  const activeRequestIdRef = useRef<string | null>(null);

  // Speech synthesis for reading question aloud
  const { isSpeaking, speak, stop: stopSpeaking } = useSpeechSynthesis();

  // Speech recognition for patient answer
  const {
    isSupported: isSpeechSupported,
    state: recognitionState,
    interimTranscript,
    errorMessage: speechError,
    startListening,
    stopListening,
    resetTranscript,
  } = useSpeechRecognition({
    lang: state.language,
    onFinalTranscript: (finalChunk) => {
      setLastInputMode('voice');
      setInputText((prev) => (prev ? `${prev} ${finalChunk}` : finalChunk));
    },
  });

  const isListening = recognitionState === 'listening';

  // Automatically read out new question if present and not flagged urgent
  useEffect(() => {
    if (state.question && !state.urgent.flagged) {
      speak(state.question.text, state.language);
    }
    // Clear input for new question
    setInputText('');
    resetTranscript();
    setSubmitError(null);

    return () => {
      stopSpeaking();
      stopListening();
    };
  }, [state.question?.id, state.language, speak, stopSpeaking, stopListening, resetTranscript, state.urgent.flagged]);

  const handleToggleRecord = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      stopSpeaking(); // don't listen while TTS is talking
      startListening();
    }
  }, [isListening, startListening, stopListening, stopSpeaking]);

  const handleReplayQuestion = useCallback(() => {
    if (state.question) {
      stopListening();
      speak(state.question.text, state.language);
    }
  }, [state.question, state.language, speak, stopListening]);

  const handleSubmitAnswer = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!state.question) return;

    const trimmed = inputText.trim();
    if (!trimmed) {
      setSubmitError('Please speak or type your answer before submitting.');
      return;
    }

    if (submitting) return;

    // Generate unique client_request_id to prevent duplicate send
    const requestId = 'req-' + Math.random().toString(36).substring(2, 9);
    activeRequestIdRef.current = requestId;

    stopListening();
    stopSpeaking();
    setSubmitting(true);
    setSubmitError(null);

    try {
      const updatedState = await apiClient.submitAnswer({
        question_id: state.question.id,
        text: trimmed,
        input_mode: lastInputMode,
        expected_revision: state.revision,
        client_request_id: requestId,
      });

      setInputText('');
      resetTranscript();
      onUpdateState(updatedState);

      // If intake completed (no more questions), proceed to review
      if (!updatedState.question || updatedState.status === 'DRAFT') {
        if (onProceedToReview) onProceedToReview();
      }
    } catch (err: any) {
      setSubmitError(err.message || 'Failed to submit response. Please retry.');
    } finally {
      setSubmitting(false);
      activeRequestIdRef.current = null;
    }
  };

  const handleSkip = async () => {
    if (!state.question || submitting) return;

    const requestId = 'req-skip-' + Math.random().toString(36).substring(2, 9);
    stopListening();
    stopSpeaking();
    setSubmitting(true);
    setSubmitError(null);

    try {
      const updatedState = await apiClient.skipQuestion({
        question_id: state.question.id,
        expected_revision: state.revision,
        client_request_id: requestId,
      });

      setInputText('');
      resetTranscript();
      onUpdateState(updatedState);

      if (!updatedState.question || updatedState.status === 'DRAFT') {
        if (onProceedToReview) onProceedToReview();
      }
    } catch (err: any) {
      setSubmitError(err.message || 'Failed to skip question.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcknowledgeUrgent = async () => {
    setSubmitting(true);
    try {
      const updated = await apiClient.acknowledgeUrgent(state.revision);
      onUpdateState(updated);
    } catch (err: any) {
      setSubmitError(err.message || 'Failed to acknowledge alert.');
    } finally {
      setSubmitting(false);
    }
  };

  // If all questions are finished
  if (!state.question || state.status === 'DRAFT') {
    return (
      <div className="patient-container">
        <div className="patient-intake-card intake-complete-card">
          <span className="complete-badge">✅ Intake Questions Completed</span>
          <h2>All initial questions have been recorded!</h2>
          <p>
            Your responses have been structured for your doctor. You can now review, edit, or add medical reports.
          </p>
          <div className="intake-actions">
            {onProceedToReview && (
              <button type="button" className="patient-btn-submit" onClick={onProceedToReview}>
                Review Summary & Documents / सारांश देखें →
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="patient-container" role="main">
      {/* Header */}
      <header className="patient-header">
        <div className="patient-brand">
          <span className="brand-logo" aria-hidden="true">🩺</span>
          <div>
            <h1 className="patient-title">Pre-Consultation Intake</h1>
            <p className="patient-subtitle">
              Token: <code>{state.token_hint}</code> | Revision: {state.revision}
            </p>
          </div>
        </div>
        <div className="intake-lang-pill">
          <span>{state.language}</span>
        </div>
      </header>

      {/* Urgent Warning Banner if Flagged */}
      {state.urgent.flagged && (
        <div className="patient-urgent-alert" role="alert">
          <div className="urgent-header">
            <span className="urgent-icon" aria-hidden="true">🚨</span>
            <strong>CRITICAL SYMPTOM ALERT / आवश्यक सूचना</strong>
          </div>
          <p>{state.urgent.message || 'Potentially urgent symptoms detected. Please contact clinic staff immediately.'}</p>
          {!state.urgent.acknowledged && (
            <button
              type="button"
              className="btn-urgent-ack"
              onClick={handleAcknowledgeUrgent}
              disabled={submitting}
            >
              I Understand / मैंने समझ लिया (Acknowledge)
            </button>
          )}
        </div>
      )}

      {/* Question Card */}
      <div className="patient-intake-card">
        <div className="question-header">
          <span className="question-badge">Question / प्रश्न</span>
          {state.question.skippable && <span className="skippable-tag">Optional / ऐच्छिक</span>}
        </div>

        <h2 className="current-question-text" id="question-text">
          {state.question.text}
        </h2>

        {/* Voice Controls: Push-to-Talk & Replay */}
        <VoiceControls
          recognitionState={recognitionState}
          isListening={isListening}
          isSupported={isSpeechSupported}
          errorMessage={speechError}
          onToggleRecord={handleToggleRecord}
          onReplayQuestion={handleReplayQuestion}
          isSpeakingQuestion={isSpeaking}
          disabled={submitting}
        />

        {/* Final Editable Transcript & Text Fallback */}
        <div className="transcript-section">
          <label htmlFor="answer-input" className="patient-field-label">
            Your Answer / आपका उत्तर (Editable Transcript / संपादन योग्य):
          </label>
          <textarea
            id="answer-input"
            className="patient-transcript-textarea"
            rows={4}
            value={inputText}
            onChange={(e) => {
              setInputText(e.target.value);
              setLastInputMode('text');
            }}
            placeholder="Speak with the mic button above, or type your answer here..."
            disabled={submitting}
            aria-describedby="question-text"
          />
          {interimTranscript && (
            <div className="interim-preview" aria-live="polite">
              <em>Transcribing: {interimTranscript}...</em>
            </div>
          )}
        </div>

        {submitError && (
          <div className="patient-error-banner" role="alert">
            <span className="error-icon" aria-hidden="true">🚫</span>
            <p>{submitError}</p>
          </div>
        )}

        {/* Action Controls */}
        <div className="intake-actions-grid">
          <button
            type="button"
            className="patient-btn-submit"
            onClick={() => handleSubmitAnswer()}
            disabled={submitting || !inputText.trim()}
          >
            {submitting ? 'Submitting...' : 'Send Answer / उत्तर भेजें →'}
          </button>

          {state.question.skippable && (
            <button
              type="button"
              className="patient-btn-secondary"
              onClick={handleSkip}
              disabled={submitting}
            >
              Skip Question / छोड़ें
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
