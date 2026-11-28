import React from 'react';
import { Language } from '../types';

interface LanguageSelectorProps {
  value: Language;
  onChange: (language: Language) => void;
  disabled?: boolean;
}

interface LanguageOption {
  code: Language;
  label: string;
  nativeLabel: string;
}

const LANGUAGES: LanguageOption[] = [
  { code: 'en-IN', label: 'English', nativeLabel: 'English (India)' },
  { code: 'hi-IN', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'kn-IN', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { code: 'mixed', label: 'Hinglish / Mixed', nativeLabel: 'Mixed (English + Hindi)' },
];

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  value,
  onChange,
  disabled = false,
}) => {
  return (
    <div className="patient-language-selector" role="group" aria-label="Select Consultation Language">
      <label className="patient-field-label" id="language-select-label">
        Preferred Language / भाषा चुनें
      </label>
      <div className="patient-language-grid">
        {LANGUAGES.map((lang) => {
          const isSelected = value === lang.code;
          return (
            <button
              key={lang.code}
              type="button"
              className={`patient-lang-button ${isSelected ? 'active' : ''}`}
              onClick={() => onChange(lang.code)}
              disabled={disabled}
              aria-pressed={isSelected}
            >
              <span className="lang-native">{lang.nativeLabel}</span>
              <span className="lang-code">{lang.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
