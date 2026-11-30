import { useCallback, useEffect, useRef, useState } from 'react';
import { sharedApiClient, StaffApiError } from '../../shared/api/client';
import type { Amendment, Brief, DoctorAppointmentDetail, DocumentMeta, Field } from '../../shared/api/types';
import { AmendmentEditor } from './AmendmentEditor';
import { useStaffResource } from './useStaffResource';
import './doctor.css';

interface DetailProps {
  appointmentId: string;
  onBackToQueue: () => void;
  onSessionExpired?: () => void;
}

function fieldLabel(key: string) {
  const label = key.replace(/_/g, ' ');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function DoctorBriefDetail({ appointmentId, onBackToQueue, onSessionExpired }: DetailProps) {
  const read = useCallback((signal: AbortSignal) => sharedApiClient.getAppointmentDetail(appointmentId, signal), [appointmentId]);
  const { data, loading, error, refresh } = useStaffResource(read);
  useEffect(() => {
    if (error?.status === 401) onSessionExpired?.();
  }, [error, onSessionExpired]);
  const detail = data?.appointment_id === appointmentId ? data : null;

  return (
    <div className="staff-workspace">
      <div><button type="button" className="staff-button" onClick={onBackToQueue}>Back to queue</button></div>
      {error && <div className="staff-alert" role="alert">{error.message} <button type="button" className="staff-inline" onClick={() => void refresh(true)}>Retry</button></div>}
      {detail?.brief ? (
        <ReviewContent key={[appointmentId, detail.brief.revision, detail.status].join('/')} detail={detail} brief={detail.brief}
          refresh={() => void refresh(true)} canVerify={!error} onExpired={onSessionExpired} />
      ) : !error && <p className="staff-card" role="status">{loading ? 'Loading the patient brief…' : 'No shared brief is available for this appointment.'}</p>}
    </div>
  );
}

interface ReviewContentProps {
  detail: DoctorAppointmentDetail;
  brief: Brief;
  refresh: () => void;
  onExpired?: () => void;
  canVerify: boolean;
}

function ReviewContent({ detail, brief, refresh, canVerify, onExpired }: ReviewContentProps) {
  const [drafts, setDrafts] = useState<Amendment[]>([]);
  const [editing, setEditing] = useState<Field | null>(null);
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [saved, setSaved] = useState(false);
  const [downloading, setDownloading] = useState('');
  const retry = useRef<{ body: string; key: string } | null>(null);
  const verified = detail.status === 'VERIFIED';
  const amendments = detail.review?.amendments ?? drafts;
  const uncertain = brief.fields.filter(field => field.status === 'uncertain').map(field => fieldLabel(field.key));
  const missing = brief.missing_fields.map(fieldLabel);

  function handleError(cause: unknown) {
    setError(cause instanceof Error ? cause.message : 'The request failed. Please try again.');
    if (cause instanceof StaffApiError) {
      if (cause.status === 401) onExpired?.();
      if ([401, 403, 404, 409].includes(cause.status)) refresh();
    }
  }

  function saveAmendment(amendment: Amendment) {
    setDrafts(current => [...current.filter(item => item.key !== amendment.key), amendment]);
    setEditing(null);
  }

  async function verify() {
    if (verified || verifying || saved || !canVerify) return;
    setVerifying(true);
    setError('');
    const payload = { brief_revision: brief.revision, expected_review_revision: detail.review?.review_revision ?? 0, amendments: drafts };
    const body = JSON.stringify(payload);
    if (body !== retry.current?.body) {
      retry.current = { body, key: Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('') };
    }
    try {
      await sharedApiClient.verifyBrief(detail.appointment_id, payload, retry.current!.key);
      setSaved(true);
      refresh();
    } catch (cause) {
      handleError(cause);
    } finally {
      setVerifying(false);
    }
  }

  async function download(doc: DocumentMeta) {
    setDownloading(doc.id);
    setError('');
    try {
      const blob = await sharedApiClient.downloadDocument(detail.appointment_id, doc.id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = doc.original_name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (cause) {
      handleError(cause);
    } finally {
      setDownloading('');
    }
  }

  return (
    <>
      <div className="staff-between staff-page-heading">
        <div><h1>Consultation brief</h1><p className="staff-muted">Appointment <strong className="staff-token">{detail.token_hint}</strong></p></div>
        <span className={'staff-badge ' + detail.status.toLowerCase()}>{verified ? 'Physician verified' : 'Shared for review'}</span>
      </div>
      {error && <p role="alert" className="staff-alert">{error}</p>}
      <section className="staff-card staff-summary">
        <div className="staff-between"><h2>Patient summary</h2><span className="staff-meta">Shared revision {brief.shared_revision ?? brief.revision}</span></div>
        <p className="staff-narrative">{brief.patient_summary}</p>
        {(missing.length > 0 || uncertain.length > 0) && (
          <div className="staff-gaps"><h3>Follow up during consultation</h3>
            {missing.length > 0 && <p><strong>Missing</strong> {missing.join(', ')}</p>}
            {uncertain.length > 0 && <p><strong>Uncertain</strong> {uncertain.join(', ')}</p>}
          </div>
        )}
      </section>
      <section className="staff-card">
        <h2>Reported details</h2>
        <ul className="staff-fields">
          {brief.fields.map(field => {
            const amendment = amendments.find(item => item.key === field.key);
            const label = fieldLabel(field.key);
            const evidence = field.evidence;
            const source = field.source === 'document_extracted' ? 'Document extraction' : 'Patient reported';
            const sourceExists = evidence && (evidence.type === 'document'
              ? detail.documents.some(doc => doc.id === evidence.id)
              : detail.messages.some(message => message.id === evidence.id));
            return (
              <li key={field.key}>
                <div className="staff-between"><h3>{label}</h3>
                  {!verified && <button type="button" className="staff-inline" disabled={verifying || saved} aria-label={`Amend ${label.toLowerCase()}`} onClick={() => setEditing(field)}>{amendment ? 'Edit amendment' : 'Amend'}</button>}
                </div>
                <p className="staff-field-value">{field.value ?? 'Not reported'}</p>
                <div className="staff-badges">
                  <span className="staff-badge">{source}</span><span className="staff-meta">{field.status.charAt(0).toUpperCase() + field.status.slice(1)}</span>
                  {sourceExists && evidence && <a className="staff-inline" href={'#staff-source-' + evidence.id}>View {evidence.type === 'message' ? 'message' : 'document'}</a>}
                </div>
                {evidence?.excerpt && <blockquote>{evidence.excerpt}{evidence.page != null && <cite> · Page {evidence.page}</cite>}</blockquote>}
                {amendment && <div className="staff-amendment">
                  <div className="staff-between"><h4>{verified ? 'Physician amendment' : 'Pending amendment'}</h4>
                    {!verified && <button className="staff-inline" disabled={verifying || saved} onClick={() => setDrafts(items => items.filter(item => item.key !== field.key))}>Remove</button>}</div>
                  <p>{amendment.value ?? 'Not reported'} <span className="staff-meta">({amendment.status})</span></p>
                  <p className="staff-muted">Reason · {amendment.rationale}</p>
                </div>}
              </li>
            );
          })}
        </ul>
      </section>
      <div className="staff-evidence-grid">
        <section className="staff-card"><h2>Intake transcript</h2>
          {detail.messages.length ? <ol className="staff-transcript">
            {detail.messages.map(msg => <li key={msg.id} id={'staff-source-' + msg.id} tabIndex={-1}>
              <div className="staff-meta">{msg.role === 'patient' ? 'Patient' : 'MediBrief'}{msg.input_mode === 'voice' ? ' · Voice transcript' : ''}</div><p>{msg.text}</p>
            </li>)}</ol> : <p className="staff-muted">No transcript was recorded.</p>}
        </section>
        <section className="staff-card"><h2>Attachments</h2>
          {detail.documents.length ? <ul className="staff-documents">
            {detail.documents.map(doc => <li key={doc.id} id={'staff-source-' + doc.id} tabIndex={-1}>
              <h3>{doc.original_name}</h3>
              <p className="staff-meta">{Math.max(1, Math.round(doc.size_bytes / 1024))} KB · {doc.extraction_status === 'not_requested' ? 'Attachment only' : doc.extraction_status === 'sample' ? 'Sample extraction' : 'Extraction ' + doc.extraction_status}</p>
              <button className="staff-button" disabled={Boolean(downloading)} onClick={() => download(doc)}>{downloading === doc.id ? 'Downloading…' : 'Download original'}</button>
            </li>)}</ul> : <p className="staff-muted">No documents were shared.</p>}
        </section>
      </div>
      <section className="staff-card staff-between staff-verification">
        <div><h2>{verified ? 'Review verified' : 'Physician verification'}</h2>
          <p className="staff-muted">{verified && detail.review
            ? `Verified ${new Date(detail.review.verified_at).toLocaleString()} · Review ${detail.review.review_revision}`
            : 'Finish your review to save the brief and any amendments.'}</p></div>
        {!verified && <button className="staff-button primary" disabled={!canVerify || verifying || saved} onClick={verify}>
          {saved ? 'Verification saved' : verifying ? 'Verifying…' : 'Verify brief'}
        </button>}
      </section>
      {editing && <AmendmentEditor field={editing} label={fieldLabel(editing.key)} existingAmendment={drafts.find(item => item.key === editing.key)}
        onSaveAmendment={saveAmendment} onCancel={() => setEditing(null)} />}
    </>
  );
}
