const assert = require('node:assert/strict');
const { loadClient } = require('./client_harness');

async function run() {
  const client = await loadClient();
  const realFetch = global.fetch;
  try {
    global.fetch = async (url, options) => {
      assert.equal(url, '/api/v1/staff/login');
      assert.equal(options.method, 'POST');
      assert.equal(options.credentials, 'same-origin');
      assert.deepEqual(JSON.parse(options.body), { code: 'invalid' });
      return Response.json({ error: { code: 'INVALID_STAFF_CODE', message: 'Invalid staff access code.' } }, { status: 401 });
    };
    await assert.rejects(client.staffLogin({ code: 'invalid' }), { status: 401, message: 'Invalid staff access code.' });

    global.fetch = async () => { throw new TypeError('Failed to fetch'); };
    await assert.rejects(client.staffLogin({ code: 'anything' }), { status: 0 });
    await assert.rejects(client.createAppointment(), { status: 0 });
    await assert.rejects(client.getStaffQueue(), { status: 0 });
    await assert.rejects(client.staffLogout(), { status: 0 });

    const created = { appointment_id: 'exam-1', token: 'TK-TESTABCD-12345678', token_hint: 'TK-TES***', expires_at: '2030-01-05T09:00:00Z' };
    const item = { appointment_id: created.appointment_id, token_hint: created.token_hint, status: 'ISSUED', urgent_alert: false, updated_at: '2030-01-05T08:30:00Z' };
    global.fetch = async (url, options) => {
      assert.equal(url, '/api/v1/staff/appointments');
      assert.equal(options.credentials, 'same-origin');
      if (options.method === 'POST') return Response.json(created, { status: 201 });
      return Response.json({ items: [item] });
    };
    assert.deepEqual(await client.createAppointment(), created);
    assert.deepEqual(await client.getStaffQueue(), [item]);
    console.log('Staff client passed sign-in rejection, offline error, token issue and queue contract checks.');
  } finally {
    global.fetch = realFetch;
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
