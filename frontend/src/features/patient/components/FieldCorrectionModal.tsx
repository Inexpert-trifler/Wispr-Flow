import React, { useState } from 'react';
import { Field, FieldStatus, Language } from '../types';
import { useSpeechRecognition } from '../voice/useSpeechRecognition';

interface FieldCorrectionModalProps {
  field: Field;
  language: Language;
  onSave: (fieldKey: string, newValue: string | null, status: FieldStatus, inputMode: 'voice' | 'text') => Promise<void>;
  onClose: () => void;
}

export const FieldCorrectionModal: React.FC<FieldCorrectionModalProps> = ({
  field,
  language,
  onSave,
  onClose,
}) => {
  const [value, setValue] = useState<string>(field.value || '');
  const [status, setStatus] = useState<FieldStatus>(field.status);
  const [isUnknown, setIsUnknown] = useState<boolean>(field.status === 'unknown');
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [lastInputMode, setLastInputMode] = useState<'voice' | 'text'>('text');

  // Speech recognition for voice correction
  const {
    isSupported: isVoiceSupported,
    state: recognitionState,
    startListening,
    stopListening,
  } = useSpeechRecognition({
    lang: language,
    onFinalTranscript: (chunk) => {
      setLastInputMode('voice');
      setValue((prev) => (prev ? `${prev} ${chunk}` : chunk));
      setIsUnknown(false);
      setStatus('known');
    },
  });

  const isListening = recognitionState === 'listening';

  const handleToggleVoice = () => {
    if (isListening) stopListening();
    else startListening();
  };

  const handleUnknownToggle = (checked: boolean) => {
    setIsUnknown(checked);
    if (checked) {
      setValue('');
      setStatus('unknown');
    } else {
      setStatus('known');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    stopListening();
    setError(null);

    const finalValue = isUnknown ? null : value.trim() || null;
    const finalStatus = isUnknown ? 'unknown' : status;

    setSaving(true);
    try {
      await onSave(field.key, finalValue, finalStatus, lastInputMode);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save correction.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="patient-modal-overlay" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className="patient-modal-content">
        <div className="modal-header">
          <h3 id="modal-title">Edit Field: {field.key.replace(/_/g, ' ')}</h3>
          <button type="button" className="btn-close-modal" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <form onSubmit={handleSave}>
          <p className="modal-revision-notice">
            ⚠️ <em>Saving this correction will update the brief to a new revision and require re-confirmation.</em>
          </p>

          {/* Voice Input Button */}
          {isVoiceSupported && !isUnknown && (
            <div className="modal-voice-row">
              <button
                type="button"
                className={`btn-voice-correct ${isListening ? 'listening' : ''}`}
                onClick={handleToggleVoice}
              >
                {isListening ? '⏹️ Stop Speaking' : '🎙️ Speak Correction / बोलकर बताएं'}
              </button>
            </div>
          )}

          {/* Text Input */}
          <div className="patient-form-group">
            <label htmlFor="field-edit-input" className="patient-field-label">
              Corrected Value:
            </label>
            <textarea
              id="field-edit-input"
              className="patient-text-input"
              rows={3}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setLastInputMode('text');
                if (isUnknown) setIsUnknown(false);
              }}
              disabled={isUnknown || saving}
              placeholder="e.g. 5 days, or updated medicine details..."
            />
          </div>

          {/* Status options */}
          <div className="status-options-row">
            <label className="patient-checkbox-label">
              <input
                type="checkbox"
                checked={isUnknown}
                onChange={(e) => handleUnknownToggle(e.target.checked)}
                disabled={saving}
              />
              <span>Mark as Unknown / Not applicable / जानकारी नहीं है</span>
            </label>
          </div>

          {!isUnknown && (
            <div className="patient-form-group" style={{ marginTop: '0.75rem' }}>
              <label htmlFor="status-select" className="patient-field-label">
                Certainty Status:
              </label>
              <select
                id="status-select"
                className="patient-text-input"
                value={status}
                onChange={(e) => setStatus(e.target.value as FieldStatus)}
                disabled={saving}
              >
                <option value="known">Known / निश्चित</option>
                <option value="uncertain">Uncertain / अनिश्चित</option>
              </select>
            </div>
          )}

          {error && (
            <div className="patient-error-banner" role="alert">
              <span className="error-icon" aria-hidden="true">🚫</span>
              <p>{error}</p>
            </div>
          )}

          <div className="modal-actions">
            <button type="submit" className="patient-btn-submit" disabled={saving}>
              {saving ? 'Saving...' : 'Apply Correction / संशोधन सहेजें'}
            </button>
            <button type="button" className="patient-btn-secondary" onClick={onClose} disabled={saving}>
              Cancel / रद्द करें
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
