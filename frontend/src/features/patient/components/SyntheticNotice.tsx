import React from 'react';
import { LOCALES } from '../locales.ts';
import type { Language } from '../types';

interface SyntheticNoticeProps {
  checked: boolean;
  onChange: (accepted: boolean) => void;
  disabled?: boolean;
  language?: Language;
}

export function SyntheticNotice({ checked, onChange, disabled, language = 'en-IN' }: SyntheticNoticeProps) {
  const t = LOCALES[language];
  return <section className="patient-synthetic-notice-box" aria-labelledby="notice-title">
    <div className="notice-heading">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M12 3 4 6v5c0 5 3.6 8.6 8 10 4.4-1.4 8-5 8-10V6l-8-3Z"/><path d="m8.5 12 2.2 2.2 4.8-5"/></svg>
      <h3 id="notice-title">{t.safetyNoticeTitle}</h3>
    </div>
    <p>{t.safetyNoticeBody}</p>
    <label className="patient-check"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} disabled={disabled} required />
      <span>{t.safetyNoticeAccept}</span>
    </label>
  </section>;
}
