import React from 'react';

interface SyntheticNoticeProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export const SyntheticNotice: React.FC<SyntheticNoticeProps> = ({
  checked,
  onChange,
  disabled = false,
}) => {
  return (
    <div className="patient-synthetic-notice-box" role="region" aria-label="Prototype & Safety Notice">
      <div className="notice-header">
        <span className="notice-icon" aria-hidden="true">⚠️</span>
        <strong className="notice-title">Prototype Safety Notice / प्रोटोटाइप सूचना</strong>
      </div>
      <p className="notice-text">
        MediBrief AI is a pre-consultation proof-of-concept for synthetic demonstration only.
        <strong> It does NOT provide a diagnosis, medical advice, or prescriptions.</strong>
        All collected details are prepared solely to help your doctor review your symptoms.
        If you are experiencing severe chest pain, shortness of breath, or any emergency, please alert hospital staff immediately.
      </p>
      <label className="patient-checkbox-label notice-checkbox">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          disabled={disabled}
          required
          aria-required="true"
        />
        <span className="checkbox-text">
          I understand and accept that this is a synthetic demonstration prototype.
          <br />
          <small className="notice-subtext">मैंने समझ लिया है कि यह केवल एक प्रोटोटाइप प्रदर्शन है।</small>
        </span>
      </label>
    </div>
  );
};
