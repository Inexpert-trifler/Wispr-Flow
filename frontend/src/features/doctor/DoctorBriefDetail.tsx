import React, { useState, useEffect } from 'react';
import { sharedApiClient } from '../../shared/api/client';
import { DoctorAppointmentDetail, Field, Amendment } from '../../shared/api/types';
import { AmendmentEditor } from './AmendmentEditor';

interface DoctorBriefDetailProps {
  appointmentId: string;
  onBackToQueue: () => void;
}

export const DoctorBriefDetail: React.FC<DoctorBriefDetailProps> = ({
  appointmentId,
  onBackToQueue,
}) => {
  const [detail, setDetail] = useState<DoctorAppointmentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingField, setEditingField] = useState<Field | null>(null);
  const [amendments, setAmendments] = useState<Amendment[]>([]);
  const [verifying, setVerifying] = useState(false);
  const [verifySuccess, setVerifySuccess] = useState<string | null>(null);

  const fetchDetail = async () => {
    try {
      const res = await sharedApiClient.getAppointmentDetail(appointmentId);
      setDetail(res);
      setLoading(false);
      setError(null);
    } catch (err: any) {
      setLoading(false);
      setError(err.message || 'Failed to load appointment details.');
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [appointmentId]);

  const handleSaveAmendment = (amendment: Amendment) => {
    setAmendments((prev) => {
      const filtered = prev.filter((a) => a.key !== amendment.key);
      return [...filtered, amendment];
    });
    setEditingField(null);
  };

  const handleVerify = async () => {
    if (!detail) return;
    setVerifying(true);
    setError(null);
    setVerifySuccess(null);

    try {
      const res = await sharedApiClient.verifyBrief({
        appointment_id: detail.appointment_id,
        brief_revision: detail.brief.revision,
        expected_review_revision: detail.brief.revision,
        amendments,
      });

      setVerifying(false);
      setVerifySuccess(`Brief successfully verified by physician at ${new Date(res.verified_at).toLocaleTimeString()}.`);
      fetchDetail();
    } catch (err: any) {
      setVerifying(false);
      setError(err.message || 'Verification failed. Stale revision or server error.');
    }
  };

  if (loading) {
    return <div style={styles.centerContainer}>Loading consultation details...</div>;
  }

  if (error && !detail) {
    return (
      <div style={styles.centerContainer}>
        <div style={styles.errorBox}>{error}</div>
        <button onClick={onBackToQueue} style={styles.backBtn}>
          ← Back to Queue
        </button>
      </div>
    );
  }

  if (!detail) return null;

  const { appointment, brief, transcript, documents } = detail;
  const isVerified = appointment.status === 'VERIFIED';

  return (
    <div style={styles.container}>
      {/* Header Bar */}
      <div style={styles.header}>
        <button onClick={onBackToQueue} style={styles.backBtn}>
          ← Back to Queue
        </button>
        <div style={styles.headerTitleGroup}>
          <h2 style={styles.title}>Token Hint: {appointment.token_hint}</h2>
          <span style={{ ...styles.statusBadge, ...(isVerified ? styles.verifiedBadge : styles.sharedBadge) }}>
            {appointment.status}
          </span>
        </div>
      </div>

      {error && <div style={styles.errorBanner}>{error}</div>}
      {verifySuccess && <div style={styles.successBanner}>{verifySuccess}</div>}

      {/* Urgent Alert Banner */}
      {appointment.urgent_alert && (
        <div style={styles.urgentBanner}>
          🚨 URGENT SYMPTOM ALERT FLAGGED BY PATIENT (Requires Immediate Assessment)
        </div>
      )}

      {/* Section 1: Clinical Summary Narrative */}
      <div style={styles.card}>
        <h3 style={styles.cardTitle}>📝 Consultation Brief Summary</h3>
        <p style={styles.summaryNarrative}>{brief.summary_narrative}</p>
        <div style={styles.metaRow}>
          <span>Brief Revision: v{brief.revision}</span>
          <span>Confirmed Revision: v{brief.confirmed_revision}</span>
          <span>Shared At: {new Date(brief.shared_at || Date.now()).toLocaleString()}</span>
        </div>
      </div>

      {/* Section 2: Missing / Uncertain Fields Highlight */}
      {(brief.missing_fields.length > 0 || brief.uncertain_fields.length > 0) && (
        <div style={styles.warningCard}>
          <h4 style={styles.warningTitle}>⚠️ Attention Required: Missing / Uncertain Data</h4>
          {brief.missing_fields.length > 0 && (
            <p style={styles.warningItem}>
              <strong>Missing Fields:</strong> {brief.missing_fields.join(', ')}
            </p>
          )}
          {brief.uncertain_fields.length > 0 && (
            <p style={styles.warningItem}>
              <strong>Uncertain Fields:</strong> {brief.uncertain_fields.join(', ')}
            </p>
          )}
        </div>
      )}

      {/* Section 3: Structured Fields Table with Provenance */}
      <div style={styles.card}>
        <div style={styles.tableHeaderGroup}>
          <h3 style={styles.cardTitle}>🩺 Structured Clinical Fields & Provenance</h3>
        </div>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Field</th>
              <th style={styles.th}>Reported Value</th>
              <th style={styles.th}>Status</th>
              <th style={styles.th}>Provenance Source</th>
              <th style={styles.th}>Action</th>
            </tr>
          </thead>
          <tbody>
            {brief.fields.map((field) => {
              const activeAmendment = amendments.find((a) => a.key === field.key);
              return (
                <tr key={field.key} style={styles.tr}>
                  <td style={styles.tdKey}>{field.key}</td>
                  <td style={styles.tdValue}>
                    {activeAmendment ? (
                      <span>
                        <s style={{ color: '#94a3b8' }}>{field.value || 'Not reported'}</s> →{' '}
                        <strong style={{ color: '#0284c7' }}>{activeAmendment.value || 'Null'}</strong>
                      </span>
                    ) : (
                      field.value || <em style={{ color: '#94a3b8' }}>Not reported</em>
                    )}
                  </td>
                  <td style={styles.td}>
                    <span style={styles.statusPill}>
                      {activeAmendment ? activeAmendment.status : field.status}
                    </span>
                  </td>
                  <td style={styles.td}>
                    <span style={styles.sourceBadge}>
                      {field.source === 'document_extracted' ? '📄 Document' : '💬 Patient Reported'}
                    </span>
                  </td>
                  <td style={styles.td}>
                    {!isVerified && (
                      <button
                        onClick={() => setEditingField(field)}
                        style={styles.amendBtn}
                      >
                        {activeAmendment ? 'Edit Amendment' : '+ Amend'}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Section 4: Clinical Amendments Applied */}
      {amendments.length > 0 && (
        <div style={styles.amendmentCard}>
          <h3 style={styles.cardTitle}>✏️ Physician Clinical Amendments ({amendments.length})</h3>
          {amendments.map((a) => (
            <div key={a.key} style={styles.amendmentItem}>
              <div style={styles.amendmentHeader}>
                <strong>{a.key}</strong> → {a.value || 'None'} ({a.status})
              </div>
              <p style={styles.amendmentRationale}>
                <em>Rationale:</em> &ldquo;{a.rationale}&rdquo;
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Section 5: Patient Dialogue Transcript & Synthetic Documents */}
      <div style={styles.gridTwoCol}>
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>💬 Intake Dialogue Transcript</h3>
          <div style={styles.transcriptList}>
            {transcript && transcript.length > 0 ? (
              transcript.map((msg) => (
                <div key={msg.id} style={msg.sender === 'user' ? styles.msgUser : styles.msgAssistant}>
                  <strong style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    {msg.sender === 'user' ? 'Patient' : 'MediBrief AI'}:
                  </strong>
                  <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.9rem' }}>{msg.text}</p>
                </div>
              ))
            ) : (
              <p style={{ color: '#94a3b8', fontStyle: 'italic' }}>No transcript recordings available.</p>
            )}
          </div>
        </div>

        <div style={styles.card}>
          <h3 style={styles.cardTitle}>📎 Uploaded Synthetic Documents</h3>
          <div style={styles.docList}>
            {documents && documents.length > 0 ? (
              documents.map((doc) => (
                <div key={doc.document_id} style={styles.docItem}>
                  <div>
                    <strong style={{ fontSize: '0.9rem', color: '#0f172a' }}>{doc.file_name}</strong>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      Status: {doc.extraction_status} | Size: {(doc.file_size_bytes / 1024).toFixed(1)} KB
                    </div>
                  </div>
                  <a href={doc.file_url} target="_blank" rel="noreferrer" style={styles.viewDocLink}>
                    View Doc ↗
                  </a>
                </div>
              ))
            ) : (
              <p style={{ color: '#94a3b8', fontStyle: 'italic' }}>No documents uploaded by patient.</p>
            )}
          </div>
        </div>
      </div>

      {/* Section 6: Verification Action Bar */}
      <div style={styles.verificationBar}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>
            {isVerified ? '✓ Brief Verified by Physician' : 'Clinical Verification'}
          </h3>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
            {isVerified
              ? 'This consultation brief has been reviewed and verified for clinical records.'
              : 'Review clinical fields, apply necessary amendments, and confirm verification.'}
          </p>
        </div>

        {!isVerified && (
          <button
            onClick={handleVerify}
            disabled={verifying}
            style={styles.verifyActionBtn}
          >
            {verifying ? 'Verifying...' : '✓ Confirm Brief Verification'}
          </button>
        )}
      </div>

      {/* Amendment Editor Modal */}
      {editingField && (
        <AmendmentEditor
          field={editingField}
          existingAmendment={amendments.find((a) => a.key === editingField.key)}
          onSaveAmendment={handleSaveAmendment}
          onCancel={() => setEditingField(null)}
        />
      )}
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    maxWidth: '1000px',
    margin: '0 auto',
    padding: '1rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '1.25rem',
  },
  centerContainer: {
    textAlign: 'center',
    padding: '3rem',
    color: '#64748b',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  backBtn: {
    padding: '0.5rem 1rem',
    fontSize: '0.85rem',
    fontWeight: 600,
    color: '#0284c7',
    backgroundColor: '#f0f9ff',
    border: '1px solid #bae6fd',
    borderRadius: '8px',
    cursor: 'pointer',
  },
  headerTitleGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
  },
  title: {
    fontSize: '1.25rem',
    fontWeight: 700,
    color: '#0f172a',
    margin: 0,
  },
  statusBadge: {
    fontSize: '0.75rem',
    fontWeight: 700,
    padding: '0.25rem 0.65rem',
    borderRadius: '9999px',
    textTransform: 'uppercase',
  },
  sharedBadge: {
    backgroundColor: '#dcfce7',
    color: '#15803d',
    border: '1px solid #86efac',
  },
  verifiedBadge: {
    backgroundColor: '#e0f2fe',
    color: '#0369a1',
    border: '1px solid #7dd3fc',
  },
  errorBox: {
    color: '#dc2626',
    backgroundColor: '#fef2f2',
    padding: '1rem',
    borderRadius: '8px',
    marginBottom: '1rem',
  },
  errorBanner: {
    color: '#dc2626',
    backgroundColor: '#fef2f2',
    padding: '0.75rem 1rem',
    borderRadius: '8px',
    border: '1px solid #fecaca',
  },
  successBanner: {
    color: '#15803d',
    backgroundColor: '#f0fdf4',
    padding: '0.75rem 1rem',
    borderRadius: '8px',
    border: '1px solid #bbf7d0',
    fontWeight: 600,
  },
  urgentBanner: {
    backgroundColor: '#fef2f2',
    color: '#b91c1c',
    fontSize: '0.85rem',
    fontWeight: 700,
    padding: '0.6rem 1rem',
    borderRadius: '8px',
    border: '1px solid #fecaca',
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    padding: '1.25rem 1.5rem',
    border: '1px solid #e2e8f0',
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
  },
  cardTitle: {
    fontSize: '1.05rem',
    fontWeight: 700,
    color: '#0f172a',
    marginBottom: '0.75rem',
    margin: 0,
  },
  summaryNarrative: {
    fontSize: '0.95rem',
    lineHeight: 1.6,
    color: '#334155',
    backgroundColor: '#f8fafc',
    padding: '1rem',
    borderRadius: '8px',
    border: '1px solid #f1f5f9',
    marginTop: '0.5rem',
  },
  metaRow: {
    display: 'flex',
    gap: '1.5rem',
    fontSize: '0.75rem',
    color: '#64748b',
    marginTop: '0.75rem',
  },
  warningCard: {
    backgroundColor: '#fffbeb',
    borderRadius: '12px',
    padding: '1rem 1.25rem',
    border: '1px solid #fde68a',
  },
  warningTitle: {
    fontSize: '0.9rem',
    fontWeight: 700,
    color: '#b45309',
    margin: '0 0 0.5rem 0',
  },
  warningItem: {
    fontSize: '0.85rem',
    color: '#78350f',
    margin: '0.2rem 0',
  },
  tableHeaderGroup: {
    marginBottom: '1rem',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left',
  },
  th: {
    padding: '0.6rem 0.75rem',
    fontSize: '0.8rem',
    fontWeight: 700,
    color: '#64748b',
    borderBottom: '2px solid #e2e8f0',
  },
  tr: {
    borderBottom: '1px solid #f1f5f9',
  },
  tdKey: {
    padding: '0.6rem 0.75rem',
    fontSize: '0.875rem',
    fontWeight: 600,
    color: '#0f172a',
    width: '25%',
  },
  tdValue: {
    padding: '0.6rem 0.75rem',
    fontSize: '0.875rem',
    color: '#334155',
    width: '35%',
  },
  td: {
    padding: '0.6rem 0.75rem',
    fontSize: '0.85rem',
  },
  statusPill: {
    fontSize: '0.75rem',
    fontWeight: 600,
    backgroundColor: '#f1f5f9',
    color: '#475569',
    padding: '0.2rem 0.5rem',
    borderRadius: '6px',
  },
  sourceBadge: {
    fontSize: '0.75rem',
    fontWeight: 600,
    backgroundColor: '#e0f2fe',
    color: '#0369a1',
    padding: '0.2rem 0.5rem',
    borderRadius: '6px',
  },
  amendBtn: {
    padding: '0.3rem 0.6rem',
    fontSize: '0.75rem',
    fontWeight: 600,
    color: '#0284c7',
    backgroundColor: '#ffffff',
    border: '1px solid #0284c7',
    borderRadius: '6px',
    cursor: 'pointer',
  },
  amendmentCard: {
    backgroundColor: '#f0f9ff',
    borderRadius: '12px',
    padding: '1.25rem',
    border: '1px solid #bae6fd',
  },
  amendmentItem: {
    backgroundColor: '#ffffff',
    padding: '0.75rem',
    borderRadius: '8px',
    border: '1px solid #e0f2fe',
    marginTop: '0.5rem',
  },
  amendmentHeader: {
    fontSize: '0.875rem',
    color: '#0369a1',
  },
  amendmentRationale: {
    fontSize: '0.8rem',
    color: '#64748b',
    margin: '0.25rem 0 0 0',
  },
  gridTwoCol: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '1.25rem',
  },
  transcriptList: {
    maxHeight: '220px',
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem',
    marginTop: '0.5rem',
  },
  msgUser: {
    backgroundColor: '#f0f9ff',
    padding: '0.5rem 0.75rem',
    borderRadius: '8px',
    alignSelf: 'flex-start',
    maxWidth: '90%',
  },
  msgAssistant: {
    backgroundColor: '#f8fafc',
    padding: '0.5rem 0.75rem',
    borderRadius: '8px',
    alignSelf: 'flex-end',
    maxWidth: '90%',
  },
  docList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem',
    marginTop: '0.5rem',
  },
  docItem: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '0.6rem 0.85rem',
    backgroundColor: '#f8fafc',
    borderRadius: '8px',
    border: '1px solid #e2e8f0',
  },
  viewDocLink: {
    fontSize: '0.8rem',
    fontWeight: 600,
    color: '#0284c7',
    textDecoration: 'none',
  },
  verificationBar: {
    backgroundColor: '#ffffff',
    borderRadius: '12px',
    padding: '1.25rem 1.5rem',
    border: '1px solid #cbd5e1',
    boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  verifyActionBtn: {
    padding: '0.75rem 1.5rem',
    fontSize: '0.95rem',
    fontWeight: 700,
    color: '#ffffff',
    backgroundColor: '#16a34a',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
    boxShadow: '0 2px 4px rgba(22, 163, 74, 0.2)',
  },
};
