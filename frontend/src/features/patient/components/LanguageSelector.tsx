import React from 'react';
import { LOCALES } from '../locales.ts';
import type { Language } from '../types';

const languages: [Language, string, string][] = [
  ['gu-IN', 'ગુજરાતી', 'Gujarati'],
  ['hi-IN', 'हिन्दी', 'Hindi'],
  ['en-IN', 'English', 'English'],
  ['bn-IN', 'বাংলা', 'Bengali'],
  ['te-IN', 'తెలుగు', 'Telugu'],
  ['mr-IN', 'मराठी', 'Marathi'],
  ['ta-IN', 'தமிழ்', 'Tamil'],
  ['ur-IN', 'اردو', 'Urdu'],
  ['kn-IN', 'ಕನ್ನಡ', 'Kannada'],
  ['or-IN', 'ଓଡ଼ିଆ', 'Odia'],
  ['ml-IN', 'മലയാളം', 'Malayalam'],
  ['pa-IN', 'ਪੰਜਾਬੀ', 'Punjabi'],
  ['as-IN', 'অসমীয়া', 'Assamese'],
  ['mai-IN', 'मैथिली', 'Maithili'],
  ['sat-IN', 'ᱥᱟᱱတာᱞᱤ', 'Santali'],
  ['ks-IN', 'कॉशुर', 'Kashmiri'],
  ['ne-IN', 'नेपाली', 'Nepali'],
  ['kok-IN', 'कोंकणी', 'Konkani'],
  ['sd-IN', 'सिंधी', 'Sindhi'],
  ['doi-IN', 'डोगरी', 'Dogri'],
  ['mni-IN', 'মৈতৈলোન્', 'Manipuri'],
  ['brx-IN', 'बड़ो', 'Bodo'],
  ['sa-IN', 'संस्कृतम्', 'Sanskrit'],
  ['mixed', 'Mixed', 'Hindi + English'],
];

interface LanguageSelectorProps {
  value: Language;
  onChange: (language: Language) => void;
  disabled?: boolean;
}

export function LanguageSelector({ value, onChange, disabled }: LanguageSelectorProps) {
  return <fieldset className="patient-language-selector" disabled={disabled}>
    <legend>{LOCALES[value].selectLanguage}</legend>
    <div className="patient-language-grid">
      {languages.map(([code, name, description]) => <label key={code} className="patient-lang-option">
        <input type="radio" name="check-in-language" value={code} checked={value === code} onChange={() => onChange(code)} />
        <span className="lang-choice"><span lang={code === 'mixed' ? 'en' : code}>{name}</span>{description !== name && <small>{description}</small>}</span>
      </label>)}
    </div>
  </fieldset>;
}
