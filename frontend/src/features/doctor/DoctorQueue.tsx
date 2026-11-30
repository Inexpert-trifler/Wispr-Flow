import { useEffect, useState } from 'react';
import { sharedApiClient } from '../../shared/api/client';
import type { AppointmentStatus } from '../../shared/api/types';
import { TokenGenerator } from './TokenGenerator';
import { useStaffResource } from './useStaffResource';
import './doctor.css';

const statusLabels: Record<AppointmentStatus, string> = {
  ISSUED: 'Token issued', INTAKE: 'In progress', DRAFT: 'Draft', CONFIRMED: 'Confirmed',
  SHARED: 'Ready for review', VERIFIED: 'Verified', WITHDRAWN: 'Withdrawn', EXPIRED: 'Expired',
};

const loadQueue = (signal: AbortSignal) => sharedApiClient.getStaffQueue(signal);
type Filter = 'ALL' | 'SHARED' | 'VERIFIED';

interface DoctorQueueProps {
  onSelectAppointment: (id: string) => void;
  onLogout: () => void;
}

export function DoctorQueue({ onSelectAppointment, onLogout }: DoctorQueueProps) {
  const { data, error, loading, updatedAt, refresh } = useStaffResource(loadQueue);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [logoutError, setLogoutError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);
  const queue = data ?? [];
  const filtered = filter === 'ALL' ? queue : queue.filter(item => item.status === filter);

  useEffect(() => {
    if (error?.status === 401) onLogout();
  }, [error, onLogout]);

  async function signOut() {
    setLoggingOut(true);
    setLogoutError('');
    try {
      await sharedApiClient.staffLogout();
      onLogout();
    } catch (cause) {
      setLogoutError(cause instanceof Error ? cause.message : 'Unable to sign out.');
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="staff-workspace">
      <div className="staff-between staff-page-heading">
        <div><h1>Appointment queue</h1><p className="staff-muted">Manage check-in invitations and review shared patient briefs.</p></div>
        <button type="button" className="staff-button" disabled={loggingOut} onClick={signOut}>{loggingOut ? 'Signing out…' : 'Sign out'}</button>
      </div>
      {logoutError && <p role="alert" className="staff-alert">{logoutError}</p>}
      <TokenGenerator onTokenCreated={() => void refresh(true)} onSessionExpired={onLogout} />
      <section className="staff-card staff-list-panel" aria-label="Appointments">
        <div className="staff-between staff-toolbar">
          <div role="group" aria-label="Filter appointments" className="staff-filters">
            {(['ALL', 'SHARED', 'VERIFIED'] as const).map(key => (
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                {key === 'ALL' ? 'All' : statusLabels[key]}{' '}
                <span>{key === 'ALL' ? queue.length : queue.filter(item => item.status === key).length}</span>
              </button>
            ))}
          </div>
          <button type="button" className="staff-button" onClick={() => void refresh()} disabled={loading}>Refresh</button>
        </div>
        {error && <p className="staff-alert" role="alert">{error.message}</p>}
        {data === null ? (
          <p className="staff-empty" role="status">{loading ? 'Loading appointments…' : 'The queue is unavailable.'}</p>
        ) : filtered.length === 0 ? (
          <div className="staff-empty"><h3>{filter === 'ALL' ? 'Your queue is empty' : filter === 'SHARED' ? 'No briefs waiting for review' : 'No verified briefs yet'}</h3>
            <p>{filter === 'ALL' ? 'Issue a token to start the first check-in.' : filter === 'SHARED' ? 'Patient briefs appear here after sharing.' : 'Completed clinical reviews will appear here.'}</p></div>
        ) : (
          <ul className="staff-queue-list">
            {filtered.map(item => (
              <li key={item.appointment_id}>
                <div className="staff-token-col"><span className="staff-meta">Appointment token</span><strong className="staff-token">{item.token_hint}</strong></div>
                <div className="staff-badges"><span className={'staff-badge ' + item.status.toLowerCase()}>{statusLabels[item.status]}</span>
                  {item.urgent_alert && <span className="staff-badge urgent">Urgent flag</span>}</div>
                <div className="staff-time"><span className="staff-meta">Updated</span>
                  <time dateTime={item.updated_at}>{new Date(item.updated_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time></div>
                {item.status === 'SHARED' || item.status === 'VERIFIED' ? (
                  <button className="staff-button" onClick={() => onSelectAppointment(item.appointment_id)}>
                    {item.status === 'VERIFIED' ? 'View brief' : 'Review brief'}
                  </button>
                ) : <span className="staff-private">{item.status === 'WITHDRAWN' ? 'Access withdrawn' : item.status === 'EXPIRED' ? 'Token expired' : 'Awaiting share'}</span>}
              </li>
            ))}
          </ul>
        )}
        {updatedAt && <p className="staff-sync">Last synced {updatedAt.toLocaleTimeString()}</p>}
      </section>
    </div>
  );
}
