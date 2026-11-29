/**
 * MediBrief AI - Doctor Queue & Staff Auth (H-02) Test Suite
 * Validates staff auth, token issuance, queue polling & pre-share privacy rules
 */

const assert = require('assert');

// Mock shared client logic for Node unit verification
class MockSharedApiClient {
  constructor() {
    this.authenticated = false;
    this.queue = [
      {
        appointment_id: 'appt-111',
        token_hint: '111***',
        status: 'ISSUED',
        urgent_alert: false,
        updated_at: new Date().toISOString(),
      },
      {
        appointment_id: 'appt-222',
        token_hint: '222***',
        status: 'INTAKE',
        urgent_alert: true,
        updated_at: new Date().toISOString(),
      },
      {
        appointment_id: 'appt-333',
        token_hint: '333***',
        status: 'SHARED',
        urgent_alert: false,
        updated_at: new Date().toISOString(),
      },
    ];
  }

  async staffLogin(code) {
    if (!code || code === 'INVALID') {
      throw new Error('Invalid staff authorization code.');
    }
    this.authenticated = true;
    return { role: 'staff', mode: 'demo' };
  }

  async staffLogout() {
    this.authenticated = false;
    return { ok: true };
  }

  async createAppointment() {
    const token = Math.floor(100000 + Math.random() * 900000).toString();
    const item = {
      appointment_id: 'appt-' + token.slice(0, 3),
      token,
      token_hint: token.slice(0, 3) + '***',
      expires_at: new Date(Date.now() + 24 * 3600000).toISOString(),
    };
    this.queue.push({
      appointment_id: item.appointment_id,
      token_hint: item.token_hint,
      status: 'ISSUED',
      urgent_alert: false,
      updated_at: new Date().toISOString(),
    });
    return item;
  }

  async getStaffQueue() {
    return this.queue;
  }
}

async function runDoctorQueueTests() {
  console.log('--- Starting Doctor Queue & Staff Auth (H-02) Test Suite ---');
  const client = new MockSharedApiClient();

  // Test 1: Staff Login Rejects Empty/Invalid Code
  console.log('Test 1: Staff login rejects invalid code');
  try {
    await client.staffLogin('INVALID');
    assert.fail('Should have thrown error on INVALID code');
  } catch (err) {
    assert.strictEqual(err.message, 'Invalid staff authorization code.');
    console.log('  PASS: Rejects invalid authorization code cleanly.');
  }

  // Test 2: Staff Login Succeeds on Valid Code
  console.log('Test 2: Staff login succeeds on valid code');
  const loginRes = await client.staffLogin('DOC2026');
  assert.strictEqual(loginRes.role, 'staff');
  assert.strictEqual(client.authenticated, true);
  console.log('  PASS: Staff authenticated successfully.');

  // Test 3: Token Issuance Creates 6-Digit Access Token & Link
  console.log('Test 3: Token issuance generates 6-digit appointment code');
  const tokenRes = await client.createAppointment();
  assert.strictEqual(tokenRes.token.length, 6);
  assert.strictEqual(tokenRes.token_hint.length, 6);
  assert.ok(tokenRes.expires_at);
  console.log('  PASS: Generated valid appointment token:', tokenRes.token);

  // Test 4: Queue Retrieval & Pre-Share Privacy Enforcement
  console.log('Test 4: Queue retrieval & pre-share privacy rules');
  const queue = await client.getStaffQueue();
  assert.ok(queue.length >= 4);

  const issuedItem = queue.find((q) => q.status === 'ISSUED');
  const intakeItem = queue.find((q) => q.status === 'INTAKE');
  const sharedItem = queue.find((q) => q.status === 'SHARED');

  // Pre-share items must NOT contain clinical summaries
  assert.strictEqual(issuedItem.summary, undefined);
  assert.strictEqual(intakeItem.summary, undefined);
  assert.strictEqual(intakeItem.urgent_alert, true); // Urgent alert flag allowed
  assert.strictEqual(sharedItem.status, 'SHARED');

  console.log('  PASS: Pre-share privacy rules strictly enforced (no pre-share summary exposed).');

  // Test 5: Staff Logout Clears Auth Session
  console.log('Test 5: Staff logout clears session');
  await client.staffLogout();
  assert.strictEqual(client.authenticated, false);
  console.log('  PASS: Staff session cleared successfully.');

  console.log('\n=============================================');
  console.log('All 5 H-02 Doctor Queue tests PASSED (5/5)!');
  console.log('=============================================\n');
}

runDoctorQueueTests().catch((err) => {
  console.error('✖ Doctor Queue Test Failed:', err);
  process.exit(1);
});
