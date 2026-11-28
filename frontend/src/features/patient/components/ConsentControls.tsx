import React from 'react';

interface ConsentControlsProps {
  voiceConsent: boolean;
  onVoiceConsentChange: (consent: boolean) => void;
  staffAlertConsent: boolean;
  onStaffAlertConsentChange: (consent: boolean) => void;
  disabled?: boolean;
}

export const ConsentControls: React.FC<ConsentControlsProps> = ({
  voiceConsent,
  onVoiceConsentChange,
  staffAlertConsent,
  onStaffAlertConsentChange,
  disabled = false,
}) => {
  return (
    <div className="patient-consent-group" role="group" aria-label="Patient Optional Consents">
      <h3 className="patient-consent-title">Optional Preferences & Consents</h3>

      {/* Voice Processing Consent */}
      <div className="consent-item">
        <label className="patient-checkbox-label">
          <input
            type="checkbox"
            checked={voiceConsent}
            onChange={(e) => onVoiceConsentChange(e.target.checked)}
            disabled={disabled}
          />
          <span className="checkbox-text">
            <strong>Enable Voice Input & Speech / वॉइस इनपुट चालू करें</strong>
            <span className="consent-description">
              Allows using your microphone to answer questions via browser speech recognition and readback. 
              If unchecked, you can easily type all your responses. No audio recordings are permanently stored.
            </span>
          </span>
        </label>
      </div>

      {/* Staff Alert Consent */}
      <div className="consent-item">
        <label className="patient-checkbox-label">
          <input
            type="checkbox"
            checked={staffAlertConsent}
            onChange={(e) => onStaffAlertConsentChange(e.target.checked)}
            disabled={disabled}
          />
          <span className="checkbox-text">
            <strong>Urgent Symptom Staff Alert / तत्काल स्टाफ अलर्ट</strong>
            <span className="consent-description">
              If enabled, clinic staff will receive an alert if your answers report potentially critical symptoms.
              If unchecked, warning messages will only be displayed on your personal screen.
            </span>
          </span>
        </label>
      </div>
    </div>
  );
};
