import React from 'react';
import { LOCALES } from '../locales.ts';
import type { Language } from '../types';

interface ConsentControlsProps {
  voiceConsent: boolean;
  onVoiceConsentChange: (granted: boolean) => void;
  staffAlertConsent: boolean;
  onStaffAlertConsentChange: (granted: boolean) => void;
  disabled?: boolean;
  language?: Language;
}

export function ConsentControls({voiceConsent, onVoiceConsentChange, staffAlertConsent, onStaffAlertConsentChange, disabled, language = 'en-IN'}: ConsentControlsProps) {
  const t = LOCALES[language];
  return <fieldset className="patient-permissions" disabled={disabled}>
    <legend>{t.preferences}</legend>
    <label className="patient-check"><input type="checkbox" checked={voiceConsent} onChange={e => onVoiceConsentChange(e.target.checked)} />
      <span>{t.voiceConsentTitle}<small>{t.voiceConsentDesc}</small></span>
    </label>
    <label className="patient-check"><input type="checkbox" checked={staffAlertConsent} onChange={e => onStaffAlertConsentChange(e.target.checked)} />
      <span>{t.alertConsentTitle}<small>{t.alertConsentDesc}</small></span>
    </label>
  </fieldset>;
}
