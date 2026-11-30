const assert = require('node:assert/strict');
const { loadClient } = require('./client_harness');

async function run() {
  const client = await loadClient();
  const realFetch = global.fetch;
  const id = 'appointment-1';
  const base = '/api/v1/staff/appointments/' + id;
  const detail = {
    appointment_id: id, token_hint: 'TK-TES***', status: 'SHARED', review: null,
    brief: { appointment_id: id, patient_summary: 'Example summary', revision: 4, confirmed_revision: 4, shared_revision: 4, fields: [], missing_fields: [] },
    messages: [], documents: [],
  };
  try {
    global.fetch = async (url, options) => {
      assert.equal(url, base);
      assert.equal(options.credentials, 'same-origin');
      return Response.json(detail);
    };
    assert.deepEqual(await client.getAppointmentDetail(id), detail);

    const amendment = { key: 'onset_duration', value: 'Five days', status: 'known', rationale: 'Clarified during review.' };
    const payload = { brief_revision: 4, expected_review_revision: 0, amendments: [amendment] };
    const key = 'single-verification-attempt';
    global.fetch = async (url, options) => {
      assert.equal(url, base + '/verify');
      assert.equal(options.method, 'POST');
      assert.equal(options.headers['Idempotency-Key'], key);
      assert.deepEqual(JSON.parse(options.body), payload);
      return Response.json({ error: { code: 'STALE_REVISION', message: 'Reload the brief.' } }, { status: 409 });
    };
    await assert.rejects(client.verifyBrief(id, payload, key), { status: 409, message: 'Reload the brief.' });
    global.fetch = async () => { throw new TypeError('Failed to fetch'); };
    await assert.rejects(client.verifyBrief(id, payload, key), { status: 0 });

    global.fetch = async (url, options) => {
      assert.equal(url, base + '/documents/doc%201');
      assert.equal(options.credentials, 'same-origin');
      return new Response('%PDF-synthetic', { headers: { 'Content-Type': 'application/pdf' } });
    };
    const file = await client.downloadDocument(id, 'doc 1');
    assert.equal(file.type, 'application/pdf');
    assert.equal(await file.text(), '%PDF-synthetic');
    global.fetch = async () => Response.json({ error: { code: 'FORBIDDEN_WITHDRAWN', message: 'Consent withdrawn.' } }, { status: 403 });
    await assert.rejects(client.getAppointmentDetail(id), { status: 403 });
    await assert.rejects(client.downloadDocument(id, 'doc 1'), { status: 403 });
    console.log('Staff client passed brief, amendment, stale revision, download and withdrawn-access contract checks.');
  } finally {
    global.fetch = realFetch;
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
