import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Amendment, Field, FieldStatus } from '../../shared/api/types';

interface AmendmentEditorProps {
  field: Field;
  label: string;
  existingAmendment?: Amendment;
  onSaveAmendment: (amendment: Amendment) => void;
  onCancel: () => void;
}

export function AmendmentEditor({ field, label, existingAmendment, onSaveAmendment, onCancel }: AmendmentEditorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState((existingAmendment ?? field).value ?? '');
  const [status, setStatus] = useState<FieldStatus>((existingAmendment ?? field).status);
  const [rationale, setRationale] = useState(existingAmendment?.rationale ?? '');
  const [error, setError] = useState('');

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  function save(event: FormEvent) {
    event.preventDefault();
    if (!rationale.trim() || (status !== 'unknown' && !value.trim())) {
      setError('Add a reason and a value for any field marked known or uncertain.');
      return;
    }
    onSaveAmendment({ key: field.key, value: status === 'unknown' ? null : value.trim(), status, rationale: rationale.trim() });
  }

  return (
    <dialog className="staff-dialog" ref={dialog} aria-labelledby="amend-title" onCancel={event => { event.preventDefault(); onCancel(); }}>
      <h2 id="amend-title">Amend {label.toLowerCase()}</h2>
      <p className="staff-origin">Original entry <strong>{field.value ?? 'Not reported'}</strong></p>
      <form className="staff-form" onSubmit={save}>
        <label htmlFor="amend-status">Status</label>
        <select id="amend-status" value={status} onChange={e => setStatus(e.target.value as FieldStatus)}>
          <option value="known">Known</option><option value="uncertain">Uncertain</option><option value="unknown">Unknown</option>
        </select>
        {status !== 'unknown' && <><label htmlFor="amend-value">Amended value</label>
          <textarea id="amend-value" rows={2} value={value} required onChange={e => setValue(e.target.value)} /></>}
        <label htmlFor="amend-reason">Reason for amendment</label>
        <textarea id="amend-reason" rows={3} required value={rationale} onChange={e => setRationale(e.target.value)} />
        {error && <p className="staff-alert" role="alert">{error}</p>}
        <div className="staff-actions"><button type="button" className="staff-button" onClick={onCancel}>Cancel</button>
          <button className="staff-button primary" type="submit">Save amendment</button></div>
      </form>
    </dialog>
  );
}
