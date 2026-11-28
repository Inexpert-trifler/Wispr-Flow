import React from 'react';
import { SpeechRecognitionState } from '../types';

interface VoiceControlsProps {
  recognitionState: SpeechRecognitionState;
  isListening: boolean;
  isSupported: boolean;
  errorMessage: string | null;
  onToggleRecord: () => void;
  onReplayQuestion?: () => void;
  isSpeakingQuestion?: boolean;
  disabled?: boolean;
}

export const VoiceControls: React.FC<VoiceControlsProps> = ({
  recognitionState,
  isListening,
  isSupported,
  errorMessage,
  onToggleRecord,
  onReplayQuestion,
  isSpeakingQuestion = false,
  disabled = false,
}) => {
  return (
    <div className="patient-voice-controls" role="region" aria-label="Voice Intake Controls">
      <div className="voice-buttons-bar">
        {/* Push-to-Talk / Toggle Recording Button */}
        <button
          type="button"
          className={`mic-action-btn ${isListening ? 'listening pulse' : ''} ${
            !isSupported ? 'unsupported' : ''
          }`}
          onClick={onToggleRecord}
          disabled={disabled || !isSupported}
          aria-pressed={isListening}
          aria-label={isListening ? 'Stop Speaking' : 'Press to Speak Your Answer'}
        >
          <span className="mic-icon" aria-hidden="true">
            {isListening ? '⏹️' : '🎙️'}
          </span>
          <span className="mic-btn-text">
            {isListening
              ? 'Listening... Tap to Stop / बोलना समाप्त करें'
              : 'Tap to Speak / बोलकर उत्तर दें'}
          </span>
        </button>

        {/* Read / Replay Question Aloud Button */}
        {onReplayQuestion && (
          <button
            type="button"
            className={`speaker-action-btn ${isSpeakingQuestion ? 'speaking' : ''}`}
            onClick={onReplayQuestion}
            disabled={disabled}
            aria-label="Replay Question Aloud"
            title="Read Question Aloud / प्रश्न दोबारा सुनें"
          >
            <span aria-hidden="true">{isSpeakingQuestion ? '🔊' : '🔈'}</span>
            <span>{isSpeakingQuestion ? 'Speaking...' : 'Listen Question / प्रश्न सुनें'}</span>
          </button>
        )}
      </div>

      {/* Voice Status State Indicator */}
      <div className="voice-status-feedback">
        {isListening && (
          <div className="status-indicator listening-indicator" role="status">
            <span className="pulse-dot" aria-hidden="true" />
            <span>Listening to microphone... Speak clearly.</span>
          </div>
        )}

        {recognitionState === 'processing' && (
          <div className="status-indicator processing-indicator" role="status">
            <span>Processing speech transcription...</span>
          </div>
        )}

        {errorMessage && (
          <div className="voice-error-callout" role="alert">
            <span aria-hidden="true">⚠️</span>
            <span>{errorMessage}</span>
          </div>
        )}

        {!isSupported && (
          <div className="voice-unsupported-note" role="note">
            <span>Voice input is not supported in this browser. Please use the text input below.</span>
          </div>
        )}
      </div>

      {/* Language accuracy note */}
      <p className="voice-disclaimer">
        <small>
          Note: Mixed Hindi/English or regional Kannada accents depend on browser speech engines.
          You can edit the transcribed text anytime before sending.
        </small>
      </p>
    </div>
  );
};
