import React, { useState } from 'react';
import { sharedApiClient, StaffApiError } from '../../shared/api/client';
import type { CreateAppointmentResponse } from '../../shared/api/types';

interface TokenGeneratorProps {
  onTokenCreated: () => void;
  onSessionExpired?: () => void;
}

export function TokenGenerator({ onTokenCreated, onSessionExpired }: TokenGeneratorProps) {
  const [appointment, setAppointment] = useState<CreateAppointmentResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copyMessage, setCopyMessage] = useState('');

  async function generate() {
    if (busy) return;
    setBusy(true);
    setError('');
    setCopyMessage('');
    try {
      setAppointment(await sharedApiClient.createAppointment());
      onTokenCreated();
    } catch (cause) {
      if (cause instanceof StaffApiError && cause.status === 401) onSessionExpired?.();
      setError(cause instanceof Error ? cause.message : 'Unable to create an appointment.');
    } finally {
      setBusy(false);
    }
  }

  const link = new URL('/patient', window.location.origin);
  if (appointment) link.searchParams.set('token', appointment.token);

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopyMessage(`${label} copied.`);
    } catch {
      setCopyMessage(`Select the ${label.toLowerCase()} and copy it manually.`);
    }
  }

  return (
    <section className="staff-card staff-invite" aria-labelledby="staff-invite-title">
      <div className="staff-between">
        <div>
          <h2 id="staff-invite-title">New appointment</h2>
          <p className="staff-muted">Create a private check-in link for one patient.</p>
        </div>
        <button type="button" className="staff-button primary" onClick={generate} disabled={busy}>
          {busy ? 'Creating…' : 'Issue token'}
        </button>
      </div>
      {error && <p className="staff-alert" role="alert">{error}</p>}
      {appointment && (
        <div className="staff-issued">
          <div className="staff-between"><h3>Patient invitation</h3><span className="staff-help">Expires {new Date(appointment.expires_at).toLocaleString()}</span></div>
          <div className="staff-invite-values">
            <div><label htmlFor="new-token">Appointment token</label>
              <div className="staff-copy"><input id="new-token" value={appointment.token} readOnly />
                <button className="staff-button" onClick={() => copy(appointment.token, 'Token')}>Copy token</button></div>
            </div>
            <div><label htmlFor="new-link">Check-in link</label>
              <div className="staff-copy"><input id="new-link" value={link.href} readOnly />
                <button className="staff-button" onClick={() => copy(link.href, 'Link')}>Copy link</button></div>
            </div>
          </div>
          {copyMessage && <p className="staff-help" role="status">{copyMessage}</p>}
        </div>
      )}
    </section>
  );
}
