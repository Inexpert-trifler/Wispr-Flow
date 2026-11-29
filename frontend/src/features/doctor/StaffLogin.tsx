import React, { useState } from 'react';
import { sharedApiClient } from '../../shared/api/client';

interface StaffLoginProps {
  onLoginSuccess: () => void;
}

export const StaffLogin: React.FC<StaffLoginProps> = ({ onLoginSuccess }) => {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!code.trim()) {
      setError('Please enter staff authorization code.');
      return;
    }

    setLoading(true);
    try {
      await sharedApiClient.staffLogin({ code: code.trim() });
      setLoading(false);
      onLoginSuccess();
    } catch (err: any) {
      setLoading(false);
      setError(err.message || 'Invalid authorization code. Use demo code (e.g. DOC2026).');
    }
  };

  return (
    <div className="staff-login-card" style={styles.card}>
      <div style={styles.iconContainer}>🩺</div>
      <h2 style={styles.title}>Clinical Staff Portal</h2>
      <p style={styles.subtitle}>Enter staff authorization code to access patient queue</p>

      {error && <div style={styles.errorBanner}>{error}</div>}

      <form onSubmit={handleSubmit} style={styles.form}>
        <div style={styles.inputGroup}>
          <label htmlFor="staff-code" style={styles.label}>Authorization Code</label>
          <input
            id="staff-code"
            type="password"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="e.g. DOC2026"
            style={styles.input}
            disabled={loading}
            autoFocus
          />
          <small style={styles.hint}>Demo mode: enter any code (or DOC2026)</small>
        </div>

        <button type="submit" style={styles.button} disabled={loading}>
          {loading ? 'Authenticating...' : 'Sign In to Queue'}
        </button>
      </form>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  card: {
    maxWidth: '420px',
    margin: '3rem auto',
    padding: '2.5rem 2rem',
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.01)',
    textAlign: 'center',
    border: '1px solid #e2e8f0',
  },
  iconContainer: {
    fontSize: '2.5rem',
    marginBottom: '0.75rem',
  },
  title: {
    fontSize: '1.5rem',
    fontWeight: 700,
    color: '#0f172a',
    marginBottom: '0.25rem',
  },
  subtitle: {
    fontSize: '0.875rem',
    color: '#64748b',
    marginBottom: '1.5rem',
  },
  errorBanner: {
    backgroundColor: '#fef2f2',
    color: '#dc2626',
    border: '1px solid #fecaca',
    padding: '0.75rem',
    borderRadius: '8px',
    fontSize: '0.875rem',
    marginBottom: '1.25rem',
    textAlign: 'left',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '1.25rem',
  },
  inputGroup: {
    textAlign: 'left',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.35rem',
  },
  label: {
    fontSize: '0.875rem',
    fontWeight: 600,
    color: '#334155',
  },
  input: {
    padding: '0.75rem 1rem',
    fontSize: '1rem',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    outline: 'none',
  },
  hint: {
    fontSize: '0.75rem',
    color: '#94a3b8',
  },
  button: {
    padding: '0.85rem',
    fontSize: '1rem',
    fontWeight: 600,
    color: '#ffffff',
    backgroundColor: '#0284c7',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    transition: 'background-color 0.2s',
  },
};
