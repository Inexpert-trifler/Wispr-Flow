import React, { useState } from 'react';
import { sharedApiClient } from '../../shared/api/client';
import './doctor.css';

export function StaffLogin({ onLoginSuccess }: { onLoginSuccess: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    if (loading || !code.trim()) return;
    setLoading(true);
    setError('');
    try {
      await sharedApiClient.staffLogin({ code: code.trim() });
      onLoginSuccess();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to sign in. Try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="staff-card staff-login" aria-labelledby="staff-heading">
      <h2 id="staff-heading">Staff sign-in</h2>
      <p className="staff-muted">Enter your clinic access code to open the appointment queue.</p>
      <form onSubmit={signIn} className="staff-form">
        <label htmlFor="staff-code">Staff access code</label>
        <input id="staff-code" type="password" autoComplete="current-password" required
          aria-describedby={import.meta.env.DEV ? 'staff-code-hint' : undefined} value={code} onChange={e => setCode(e.target.value)} disabled={loading} />
        {import.meta.env.DEV && <p id="staff-code-hint" className="staff-help">Local demo code <code>demo-staff-123</code></p>}
        {error && <p role="alert" className="staff-alert">{error}</p>}
        <button type="submit" className="staff-button primary" disabled={loading || !code.trim()}>
          {loading ? 'Signing in…' : 'Sign in to workspace'}
        </button>
      </form>
    </section>
  );
}
