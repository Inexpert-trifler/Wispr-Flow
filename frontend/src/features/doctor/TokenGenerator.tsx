import React, { useState } from 'react';
import { sharedApiClient } from '../../shared/api/client';
import { CreateAppointmentResponse } from '../../shared/api/types';

interface TokenGeneratorProps {
  onTokenCreated?: () => void;
}

export const TokenGenerator: React.FC<TokenGeneratorProps> = ({ onTokenCreated }) => {
  const [createdData, setCreatedData] = useState<CreateAppointmentResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    setLoading(true);
    setError(null);
    setCopiedToken(false);
    setCopiedLink(false);

    try {
      const res = await sharedApiClient.createAppointment();
      setCreatedData(res);
      setLoading(false);
      if (onTokenCreated) onTokenCreated();
    } catch (err: any) {
      setLoading(false);
      setError(err.message || 'Failed to issue appointment token.');
    }
  };

  const getPatientUrl = (token: string) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
    return `${origin}/?token=${token}`;
  };

  const copyToClipboard = (text: string, type: 'token' | 'link') => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text);
    }
    if (type === 'token') {
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 2000);
    } else {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  return (
    <div style={styles.card}>
      <div style={styles.header}>
        <div>
          <h3 style={styles.title}>🎫 Issue Appointment Token</h3>
          <p style={styles.subtitle}>Generate a 6-digit access code & link for a new patient intake session</p>
        </div>
        <button
          onClick={handleGenerate}
          disabled={loading}
          style={styles.generateBtn}
        >
          {loading ? 'Generating...' : '+ Issue Token'}
        </button>
      </div>

      {error && <div style={styles.error}>{error}</div>}

      {createdData && (
        <div style={styles.resultBox}>
          <div style={styles.tokenDisplay}>
            <span style={styles.tokenLabel}>Appointment Code:</span>
            <span style={styles.tokenValue}>{createdData.token}</span>
            <button
              onClick={() => copyToClipboard(createdData.token, 'token')}
              style={styles.copyBtn}
            >
              {copiedToken ? '✓ Copied!' : '📋 Copy Code'}
            </button>
          </div>

          <div style={styles.linkDisplay}>
            <span style={styles.linkLabel}>Patient Portal Link:</span>
            <input
              type="text"
              readOnly
              value={getPatientUrl(createdData.token)}
              style={styles.linkInput}
            />
            <button
              onClick={() => copyToClipboard(getPatientUrl(createdData.token), 'link')}
              style={styles.copyBtn}
            >
              {copiedLink ? '✓ Copied!' : '🔗 Copy Link'}
            </button>
          </div>

          <small style={styles.expiresHint}>
            Expires in 24 hours ({new Date(createdData.expires_at).toLocaleTimeString()})
          </small>
        </div>
      )}
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  card: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    padding: '1.25rem 1.5rem',
    border: '1px solid #e2e8f0',
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
    marginBottom: '1.5rem',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '1rem',
  },
  title: {
    fontSize: '1.1rem',
    fontWeight: 700,
    color: '#0f172a',
    margin: 0,
  },
  subtitle: {
    fontSize: '0.85rem',
    color: '#64748b',
    marginTop: '0.15rem',
  },
  generateBtn: {
    backgroundColor: '#0284c7',
    color: '#ffffff',
    padding: '0.6rem 1.2rem',
    fontSize: '0.9rem',
    fontWeight: 600,
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  error: {
    color: '#dc2626',
    backgroundColor: '#fef2f2',
    padding: '0.5rem',
    borderRadius: '6px',
    marginTop: '0.75rem',
    fontSize: '0.85rem',
  },
  resultBox: {
    marginTop: '1rem',
    padding: '1rem',
    backgroundColor: '#f0f9ff',
    borderRadius: '8px',
    border: '1px solid #bae6fd',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.75rem',
  },
  tokenDisplay: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
  },
  tokenLabel: {
    fontSize: '0.875rem',
    fontWeight: 600,
    color: '#0369a1',
  },
  tokenValue: {
    fontFamily: 'monospace',
    fontSize: '1.4rem',
    fontWeight: 800,
    letterSpacing: '2px',
    color: '#075985',
    backgroundColor: '#ffffff',
    padding: '0.2rem 0.6rem',
    borderRadius: '6px',
    border: '1px solid #93c5fd',
  },
  linkDisplay: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
  },
  linkLabel: {
    fontSize: '0.85rem',
    fontWeight: 600,
    color: '#0369a1',
    whiteSpace: 'nowrap',
  },
  linkInput: {
    flex: 1,
    padding: '0.4rem 0.6rem',
    fontSize: '0.85rem',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
  },
  copyBtn: {
    padding: '0.4rem 0.75rem',
    fontSize: '0.8rem',
    fontWeight: 600,
    color: '#0369a1',
    backgroundColor: '#ffffff',
    border: '1px solid #0284c7',
    borderRadius: '6px',
    cursor: 'pointer',
  },
  expiresHint: {
    fontSize: '0.75rem',
    color: '#64748b',
  },
};
