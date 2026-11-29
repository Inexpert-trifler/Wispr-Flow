import React, { useState } from 'react';
import { Field, Amendment, FieldStatus } from '../../shared/api/types';

interface AmendmentEditorProps {
  field: Field;
  existingAmendment?: Amendment;
  onSaveAmendment: (amendment: Amendment) => void;
  onCancel: () => void;
}

export const AmendmentEditor: React.FC<AmendmentEditorProps> = ({
  field,
  existingAmendment,
  onSaveAmendment,
  onCancel,
}) => {
  const [newValue, setNewValue] = useState(existingAmendment ? existingAmendment.value || '' : field.value || '');
  const [status, setStatus] = useState<FieldStatus>(existingAmendment ? existingAmendment.status : field.status);
  const [rationale, setRationale] = useState(existingAmendment ? existingAmendment.rationale : '');
  const [error, setError] = useState<string | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rationale.trim()) {
      setError('Clinical rationale is required when adding or modifying an amendment.');
      return;
    }

    onSaveAmendment({
      key: field.key,
      value: newValue.trim() ? newValue.trim() : null,
      status,
      rationale: rationale.trim(),
    });
  };

  return (
    <div style={styles.overlay}>
      <div style={styles.modal}>
        <h3 style={styles.modalTitle}>✏️ Amend Clinical Field: {field.key}</h3>
        <p style={styles.fieldOriginal}>
          Original Value: <strong>{field.value || 'Not reported'}</strong> ({field.source})
        </p>

        {error && <div style={styles.error}>{error}</div>}

        <form onSubmit={handleSave} style={styles.form}>
          <div style={styles.inputGroup}>
            <label style={styles.label}>Amended Value:</label>
            <input
              type="text"
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
              placeholder="Enter refined clinical value"
              style={styles.input}
            />
          </div>

          <div style={styles.inputGroup}>
            <label style={styles.label}>Clinical Status:</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as FieldStatus)}
              style={styles.select}
            >
              <option value="known">Known / Verified</option>
              <option value="uncertain">Uncertain / Needs Lab</option>
              <option value="unknown">Unknown / Not Reported</option>
            </select>
          </div>

          <div style={styles.inputGroup}>
            <label style={styles.label}>Clinical Rationale (Required):</label>
            <textarea
              value={rationale}
              onChange={(e) => setRationale(e.target.value)}
              placeholder="e.g. Verified with patient during in-person auscultation / lab review"
              rows={3}
              style={styles.textarea}
            />
          </div>

          <div style={styles.actions}>
            <button type="button" onClick={onCancel} style={styles.cancelBtn}>
              Cancel
            </button>
            <button type="submit" style={styles.saveBtn}>
              Save Amendment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    padding: '1rem',
  },
  modal: {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    padding: '1.75rem',
    width: '100%',
    maxWidth: '500px',
    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
  },
  modalTitle: {
    fontSize: '1.2rem',
    fontWeight: 700,
    color: '#0f172a',
    marginBottom: '0.5rem',
  },
  fieldOriginal: {
    fontSize: '0.85rem',
    color: '#64748b',
    backgroundColor: '#f8fafc',
    padding: '0.6rem 0.85rem',
    borderRadius: '8px',
    border: '1px solid #e2e8f0',
    marginBottom: '1rem',
  },
  error: {
    color: '#dc2626',
    backgroundColor: '#fef2f2',
    padding: '0.6rem',
    borderRadius: '6px',
    fontSize: '0.85rem',
    marginBottom: '1rem',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: '1rem',
  },
  inputGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.35rem',
  },
  label: {
    fontSize: '0.85rem',
    fontWeight: 600,
    color: '#334155',
  },
  input: {
    padding: '0.6rem 0.85rem',
    fontSize: '0.9rem',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
  },
  select: {
    padding: '0.6rem 0.85rem',
    fontSize: '0.9rem',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
  },
  textarea: {
    padding: '0.6rem 0.85rem',
    fontSize: '0.9rem',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    resize: 'vertical',
  },
  actions: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '0.75rem',
    marginTop: '0.5rem',
  },
  cancelBtn: {
    padding: '0.6rem 1rem',
    fontSize: '0.875rem',
    fontWeight: 600,
    color: '#64748b',
    backgroundColor: '#f1f5f9',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
  },
  saveBtn: {
    padding: '0.6rem 1rem',
    fontSize: '0.875rem',
    fontWeight: 600,
    color: '#ffffff',
    backgroundColor: '#0284c7',
    border: 'none',
    borderRadius: '8px',
    cursor: 'pointer',
  },
};
