import type { IntakeState } from '../types';
import { LOCALES } from '../locales.ts';

export function UrgentNotice({ state, onAcknowledge, busy }: { state: IntakeState; onAcknowledge?: () => void; busy?: boolean }) {
  if (!state.urgent.flagged) return null;
  const t = LOCALES[state.language];
  return <aside className="patient-urgent-alert" role="alert">
    <h3>{t.urgentAlertTitle}</h3><p>{state.urgent.message || 'Contact clinic staff immediately.'}</p>
    {!state.urgent.acknowledged && onAcknowledge && <button className="patient-btn-secondary" onClick={onAcknowledge} disabled={busy}>{t.urgentAlertAck}</button>}
  </aside>;
}
