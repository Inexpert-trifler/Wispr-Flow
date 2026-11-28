import React, { useState, useRef } from 'react';
import { DocumentMeta } from '../types';

interface DocumentUploaderProps {
  documents: DocumentMeta[];
  onUpload: (file: File) => Promise<void>;
  disabled?: boolean;
}

const MAX_DOC_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
const MAX_DOCUMENTS = 3;

export const DocumentUploader: React.FC<DocumentUploaderProps> = ({
  documents,
  onUpload,
  disabled = false,
}) => {
  const [uploading, setUploading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);

    if (documents.length >= MAX_DOCUMENTS) {
      setError(`Maximum limit reached: You can attach at most ${MAX_DOCUMENTS} documents.`);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (file.size > MAX_DOC_SIZE) {
      setError(`File size exceeds 10MB limit (${(file.size / 1024 / 1024).toFixed(1)}MB). Please choose a smaller file.`);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      setError(`Invalid format (${file.type || 'unknown'}). Please upload a PDF, JPEG, or PNG.`);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setUploading(true);
    try {
      await onUpload(file);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      setError(err.message || 'Failed to upload document.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="patient-doc-uploader" role="region" aria-label="Medical Documents Upload">
      <div className="uploader-header">
        <h3 className="uploader-title">Attached Reports & Prescriptions / मेडिकल पर्ची या रिपोर्ट</h3>
        <span className="uploader-count">
          {documents.length} / {MAX_DOCUMENTS} uploaded
        </span>
      </div>

      <p className="uploader-subtext">
        Optional: Upload past prescriptions or lab tests (PDF, JPG, PNG up to 10MB).
        <br />
        <small className="notice-subtext">
          ⚠️ <strong>Prototype Note:</strong> Use synthetic demonstration files only. Do not upload actual real personal records.
        </small>
      </p>

      {/* Uploaded Documents List */}
      {documents.length > 0 && (
        <ul className="doc-list" aria-label="Attached documents">
          {documents.map((doc) => (
            <li key={doc.id} className="doc-item">
              <div className="doc-info">
                <span className="doc-icon" aria-hidden="true">
                  {doc.mime_type.includes('pdf') ? '📄' : '🖼️'}
                </span>
                <div>
                  <strong className="doc-name">{doc.original_name}</strong>
                  <div className="doc-meta">
                    <span>{(doc.size_bytes / 1024).toFixed(0)} KB</span>
                    <span className={`status-badge status-${doc.extraction_status}`}>
                      Status: {doc.extraction_status}
                    </span>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {error && (
        <div className="patient-error-banner" role="alert">
          <span className="error-icon" aria-hidden="true">🚫</span>
          <p>{error}</p>
        </div>
      )}

      {/* Upload Action */}
      {documents.length < MAX_DOCUMENTS && (
        <div className="upload-input-wrapper">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileSelected}
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            disabled={disabled || uploading}
            style={{ display: 'none' }}
            id="doc-file-input"
          />
          <label htmlFor="doc-file-input" className={`btn-upload ${disabled || uploading ? 'disabled' : ''}`}>
            {uploading ? 'Attaching Document...' : '📎 Upload Synthetic Report / रिपोर्ट जोड़ें'}
          </label>
        </div>
      )}
    </div>
  );
};
