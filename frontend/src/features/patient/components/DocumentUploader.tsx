import React, { useRef, useState } from 'react';
import type { DocumentMeta, Field, Language } from '../types';
import { LOCALES, fieldLabel } from '../locales.ts';

interface DocumentUploaderProps {
  documents: DocumentMeta[]; language?: Language; disabled?: boolean;
  onUpload: (file: File) => Promise<void>;
  onExtract?: (id: string) => Promise<{ document: DocumentMeta; proposed_fields: Field[] }>;
}

const statuses: Record<DocumentMeta['extraction_status'], string> = {
  not_requested: 'Attachment only', sample: 'Sample extraction', complete: 'Extraction complete', failed: 'Extraction failed', pending: 'Extraction pending',
};

export function DocumentUploader({ documents, onUpload, language = 'en-IN', onExtract, disabled }: DocumentUploaderProps) {
  const t = LOCALES[language];
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [proposals, setProposals] = useState<Record<string, Field[]>>({});
  async function upload(file?: File) {
    if (!file) return;
    setBusy(true); setError('');
    try { await onUpload(file); }
    catch (e) { setError(e instanceof Error ? e.message : 'Upload failed.'); }
    finally { setBusy(false); if (input.current) input.current.value = ''; }
  }

  async function extract(id: string) {
    if (!onExtract) return;
    setBusy(true); setError('');
    try {
      const result = await onExtract(id);
      setProposals(prev => ({ ...prev, [id]: result.proposed_fields }));
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to check this attachment.'); }
    finally { setBusy(false); }
  }

  return <section className="patient-review-section">
    <div className="patient-section-heading"><h3>{t.attachments}</h3><span className="patient-pill">{documents.length} / 3</span></div>
    <p>{t.documentHelp}</p>
    {documents.length > 0 && <ul className="patient-doc-list">{documents.map(doc => <li key={doc.id}>
      <div className="patient-doc-row"><div><strong>{doc.original_name}</strong><small>{Math.ceil(doc.size_bytes / 1024)} KB · {statuses[doc.extraction_status]}</small></div>
        {onExtract && doc.mime_type === 'application/pdf' && <button type="button" className="patient-link-button" disabled={busy || disabled} onClick={() => extract(doc.id)}>Extract PDF text</button>}</div>
      {proposals[doc.id] && <div className="patient-note" role="status">{proposals[doc.id].length ? <><strong>Unverified document suggestions</strong><ul>{proposals[doc.id].map(f => <li key={f.key}>{fieldLabel(f.key, language)} · {f.value}</li>)}</ul></> : 'No suggested fields. Your original file remains attached.'}</div>}
    </li>)}</ul>}
    {error && <p className="patient-error-banner" role="alert">{error}</p>}
    {documents.length < 3 && <><input hidden ref={input} type="file" aria-label={t.uploadDocBtn} accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={e => upload(e.target.files?.[0])} disabled={busy || disabled} />
      <button className="patient-btn-secondary" type="button" disabled={busy || disabled} onClick={() => input.current?.click()}>{busy ? '…' : t.uploadDocBtn}</button></>}
  </section>;
}
