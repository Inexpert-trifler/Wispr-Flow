import React, { useState, useEffect } from 'react';
import { sharedApiClient } from '../../shared/api/client';
import { QueueItem, AppointmentStatus } from '../../shared/api/types';
import { TokenGenerator } from './TokenGenerator';

interface DoctorQueueProps {
  onSelectAppointment?: (id: string) => void;
  onLogout?: () => void;
}

export const DoctorQueue: React.FC<DoctorQueueProps> = ({
  onSelectAppointment,
  onLogout,
}) => {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'SHARED' | 'VERIFIED'>('ALL');
  const [lastRefreshed, setLastRefreshed] = useState<string>('');

  const fetchQueue = async () => {
    try {
      const items = await sharedApiClient.getStaffQueue();
      setQueue(items);
      setLoading(false);
      setError(null);
      setLastRefreshed(new Date().toLocaleTimeString());
    } catch (err: any) {
      setLoading(false);
      setError(err.message || 'Failed to sync appointment queue.');
    }
  };

  useEffect(() => {
    fetchQueue();
    // Auto-poll queue every 5 seconds
    const timer = setInterval(() => {
      fetchQueue();
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const handleLogout = async () => {
    await sharedApiClient.staffLogout();
    if (onLogout) onLogout();
  };

  const filteredItems = queue.filter((item) => {
    if (filter === 'SHARED') return item.status === 'SHARED';
    if (filter === 'VERIFIED') return item.status === 'VERIFIED';
    return true;
  });

  const getStatusBadgeStyle = (status: AppointmentStatus): React.CSSProperties => {
    switch (status) {
      case 'SHARED':
        return { backgroundColor: '#dcfce7', color: '#15803d', border: '1px solid #86efac' };
      case 'VERIFIED':
        return { backgroundColor: '#e0f2fe', color: '#0369a1', border: '1px solid #7dd3fc' };
      case 'INTAKE':
      case 'DRAFT':
        return { backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' };
      case 'WITHDRAWN':
        return { backgroundColor: '#f3f4f6', color: '#6b7280', border: '1px solid #e5e7eb' };
      default:
        return { backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1' };
    }
  };

  return (
    <div className="doctor-queue-container" style={styles.container}>
      {/* Top Action & Status Bar */}
      <div style={styles.topBar}>
        <div>
          <h2 style={styles.queueTitle}>👨‍⚕️ Clinical Pre-Consultation Queue</h2>
          <p style={styles.lastSync}>
            Auto-sync active {lastRefreshed && `(Last updated: ${lastRefreshed})`}
          </p>
        </div>
        <div style={styles.topActions}>
          <button onClick={fetchQueue} style={styles.refreshBtn}>
            🔄 Refresh
          </button>
          <button onClick={handleLogout} style={styles.logoutBtn}>
            Sign Out
          </button>
        </div>
      </div>

      {/* Token Generator */}
      <TokenGenerator onTokenCreated={fetchQueue} />

      {/* Filter Tabs */}
      <div style={styles.filterBar}>
        <div style={styles.tabs}>
          <button
            onClick={() => setFilter('ALL')}
            style={filter === 'ALL' ? styles.activeTab : styles.tab}
          >
            All Appointments ({queue.length})
          </button>
          <button
            onClick={() => setFilter('SHARED')}
            style={filter === 'SHARED' ? styles.activeTab : styles.tab}
          >
            Shared & Ready ({queue.filter((q) => q.status === 'SHARED').length})
          </button>
          <button
            onClick={() => setFilter('VERIFIED')}
            style={filter === 'VERIFIED' ? styles.activeTab : styles.tab}
          >
            Verified ({queue.filter((q) => q.status === 'VERIFIED').length})
          </button>
        </div>
      </div>

      {error && <div style={styles.error}>{error}</div>}

      {/* Queue List */}
      {loading ? (
        <div style={styles.loadingState}>Syncing consultation queue...</div>
      ) : filteredItems.length === 0 ? (
        <div style={styles.emptyState}>
          <p style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📋</p>
          <p style={{ fontWeight: 600, color: '#334155' }}>No appointments in queue</p>
          <p style={{ fontSize: '0.85rem', color: '#94a3b8' }}>
            Click &ldquo;+ Issue Token&rdquo; above to onboard a patient for pre-consultation intake.
          </p>
        </div>
      ) : (
        <div style={styles.queueGrid}>
          {filteredItems.map((item) => {
            const isShared = item.status === 'SHARED' || item.status === 'VERIFIED';
            return (
              <div
                key={item.appointment_id}
                style={{
                  ...styles.queueCard,
                  ...(item.urgent_alert ? styles.urgentCardBorder : {}),
                }}
              >
                <div style={styles.cardHeader}>
                  <div style={styles.tokenHintGroup}>
                    <span style={styles.tokenHintLabel}>Token Hint:</span>
                    <span style={styles.tokenHintValue}>{item.token_hint}</span>
                  </div>
                  <span style={{ ...styles.statusBadge, ...getStatusBadgeStyle(item.status) }}>
                    {item.status}
                  </span>
                </div>

                {/* Privacy Safe Pre-Share Banner */}
                {item.urgent_alert && (
                  <div style={styles.urgentBanner}>
                    🚨 URGENT SYMPTOM ALERT FLAGGED BY PATIENT
                  </div>
                )}

                <div style={styles.cardBody}>
                  {isShared ? (
                    <p style={styles.sharedInfo}>
                      ✓ Brief confirmed & shared by patient with consent. Ready for clinical review.
                    </p>
                  ) : (
                    <p style={styles.preShareInfo}>
                      🔒 Pre-share intake in progress. Patient clinical summary protected until shared.
                    </p>
                  )}
                  <small style={styles.timestamp}>
                    Updated {new Date(item.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </small>
                </div>

                <div style={styles.cardFooter}>
                  <button
                    onClick={() => onSelectAppointment && onSelectAppointment(item.appointment_id)}
                    disabled={!isShared}
                    style={{
                      ...styles.actionBtn,
                      ...(isShared ? styles.actionBtnActive : styles.actionBtnDisabled),
                    }}
                  >
                    {item.status === 'VERIFIED'
                      ? 'View Verified Brief'
                      : isShared
                      ? 'Review Consultation Brief →'
                      : 'Awaiting Patient Share'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    maxWidth: '1000px',
    margin: '0 auto',
    padding: '1rem',
  },
  topBar: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '1rem',
  },
  queueTitle: {
    fontSize: '1.4rem',
    fontWeight: 700,
    color: '#0f172a',
    margin: 0,
  },
  lastSync: {
    fontSize: '0.8rem',
    color: '#64748b',
    marginTop: '0.2rem',
  },
  topActions: {
    display: 'flex',
    gap: '0.5rem',
  },
  refreshBtn: {
    padding: '0.5rem 0.85rem',
    fontSize: '0.85rem',
    fontWeight: 600,
    color: '#0284c7',
    backgroundColor: '#f0f9ff',
    border: '1px solid #bae6fd',
    borderRadius: '6px',
    cursor: 'pointer',
  },
  logoutBtn: {
    padding: '0.5rem 0.85rem',
    fontSize: '0.85rem',
    fontWeight: 600,
    color: '#64748b',
    backgroundColor: '#f1f5f9',
    border: '1px solid #cbd5e1',
    borderRadius: '6px',
    cursor: 'pointer',
  },
  filterBar: {
    marginBottom: '1rem',
  },
  tabs: {
    display: 'flex',
    gap: '0.5rem',
    borderBottom: '1px solid #e2e8f0',
    paddingBottom: '0.5rem',
  },
  tab: {
    padding: '0.4rem 0.85rem',
    fontSize: '0.85rem',
    fontWeight: 500,
    color: '#64748b',
    backgroundColor: 'transparent',
    border: 'none',
    cursor: 'pointer',
    borderRadius: '6px',
  },
  activeTab: {
    padding: '0.4rem 0.85rem',
    fontSize: '0.85rem',
    fontWeight: 700,
    color: '#0284c7',
    backgroundColor: '#e0f2fe',
    border: 'none',
    borderRadius: '6px',
  },
  error: {
    color: '#dc2626',
    backgroundColor: '#fef2f2',
    padding: '0.75rem',
    borderRadius: '8px',
    marginBottom: '1rem',
  },
  loadingState: {
    textAlign: 'center',
    padding: '3rem',
    color: '#64748b',
  },
  emptyState: {
    textAlign: 'center',
    padding: '3rem 1.5rem',
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    border: '1px dashed #cbd5e1',
  },
  queueGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
    gap: '1rem',
  },
  queueCard: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    padding: '1rem 1.25rem',
    border: '1px solid #e2e8f0',
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  urgentCardBorder: {
    borderColor: '#f87171',
    boxShadow: '0 0 0 2px #fca5a5',
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '0.75rem',
  },
  tokenHintGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.35rem',
  },
  tokenHintLabel: {
    fontSize: '0.75rem',
    color: '#64748b',
  },
  tokenHintValue: {
    fontFamily: 'monospace',
    fontWeight: 700,
    fontSize: '1rem',
    color: '#0f172a',
  },
  statusBadge: {
    fontSize: '0.7rem',
    fontWeight: 700,
    padding: '0.2rem 0.5rem',
    borderRadius: '9999px',
    textTransform: 'uppercase',
  },
  urgentBanner: {
    backgroundColor: '#fef2f2',
    color: '#b91c1c',
    fontSize: '0.75rem',
    fontWeight: 700,
    padding: '0.4rem 0.6rem',
    borderRadius: '6px',
    marginBottom: '0.75rem',
    textAlign: 'center',
    border: '1px solid #fecaca',
  },
  cardBody: {
    marginBottom: '1rem',
  },
  sharedInfo: {
    fontSize: '0.85rem',
    color: '#15803d',
    fontWeight: 500,
    marginBottom: '0.35rem',
  },
  preShareInfo: {
    fontSize: '0.85rem',
    color: '#64748b',
    fontStyle: 'italic',
    marginBottom: '0.35rem',
  },
  timestamp: {
    fontSize: '0.75rem',
    color: '#94a3b8',
  },
  cardFooter: {
    marginTop: 'auto',
  },
  actionBtn: {
    width: '100%',
    padding: '0.65rem',
    fontSize: '0.875rem',
    fontWeight: 600,
    borderRadius: '8px',
    border: 'none',
    cursor: 'pointer',
  },
  actionBtnActive: {
    backgroundColor: '#0284c7',
    color: '#ffffff',
  },
  actionBtnDisabled: {
    backgroundColor: '#f1f5f9',
    color: '#94a3b8',
    cursor: 'not-allowed',
  },
};
