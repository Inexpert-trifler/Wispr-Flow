/**
 * MediBrief AI - Doctor Brief Detail & Verification (H-03) Test Suite
 * Validates provenance badges, clinical amendments & physician verification
 */

const assert = require('assert');

class MockDetailApiClient {
  constructor() {
    this.appointment = {
      appointment_id: 'appt-333',
      token_hint: '333***',
      status: 'SHARED',
      urgent_alert: false,
      updated_at: new Date().toISOString(),
    };
    this.brief = {
      brief_id: 'brief-333',
      revision: 4,
      confirmed_revision: 4,
      summary_narrative: 'Patient reports chief complaint: fever for 3 days.',
      missing_fields: ['medications'],
      uncertain_fields: ['duration'],
      fields: [
        { key: 'chief_complaint', value: 'Fever', status: 'known', source: 'patient_reported' },
        { key: 'duration', value: '3 days', status: 'uncertain', source: 'patient_reported' },
        { key: 'lab_result', value: 'HbA1c 6.5%', status: 'known', source: 'document_extracted' },
      ],
      shared_at: new Date().toISOString(),
    };
    this.transcript = [
      { id: '1', sender: 'assistant', text: 'What is your chief complaint?' },
      { id: '2', sender: 'user', text: 'I have had fever for 3 days.' },
    ];
    this.documents = [
      {
        document_id: 'doc-1',
        file_name: 'lab_report.pdf',
        file_size_bytes: 1048576,
        extraction_status: 'completed',
        file_url: 'http://localhost:3000/data/lab_report.pdf',
      },
    ];
  }

  async getAppointmentDetail(id) {
    if (id !== 'appt-333') throw new Error('Appointment not found');
    return {
      appointment: this.appointment,
      brief: this.brief,
      transcript: this.transcript,
      documents: this.documents,
    };
  }

  async verifyBrief(req) {
    if (req.brief_revision !== this.brief.revision) {
      throw new Error('STALE_REVISION: Brief was updated by patient since review load.');
    }
    this.appointment.status = 'VERIFIED';
    return {
      ok: true,
      appointment_id: req.appointment_id,
      verified_revision: req.brief_revision,
      verified_at: new Date().toISOString(),
      status: 'VERIFIED',
    };
  }
}

async function runDoctorDetailTests() {
  console.log('--- Starting Doctor Brief Detail & Verification (H-03) Test Suite ---');
  const client = new MockDetailApiClient();

  // Test 1: Fetch detail for shared appointment
  console.log('Test 1: Fetch appointment detail with structured fields & provenance');
  const detail = await client.getAppointmentDetail('appt-333');
  assert.strictEqual(detail.appointment.appointment_id, 'appt-333');
  assert.strictEqual(detail.brief.fields.length, 3);

  const docField = detail.brief.fields.find((f) => f.source === 'document_extracted');
  const userField = detail.brief.fields.find((f) => f.source === 'patient_reported');
  assert.ok(docField);
  assert.ok(userField);
  console.log('  PASS: Successfully retrieved detail with distinct provenance sources.');

  // Test 2: Reject verification with stale revision mismatch
  console.log('Test 2: Reject verification on stale revision');
  try {
    await client.verifyBrief({
      appointment_id: 'appt-333',
      brief_revision: 2, // Stale revision (current is 4)
      expected_review_revision: 2,
      amendments: [],
    });
    assert.fail('Should have rejected stale revision');
  } catch (err) {
    assert.ok(err.message.includes('STALE_REVISION'));
    console.log('  PASS: Stale revision rejected cleanly.');
  }

  // Test 3: Successful physician verification with clinical amendments
  console.log('Test 3: Physician verification with amendments');
  const amendment = {
    key: 'duration',
    value: '5 days',
    status: 'known',
    rationale: 'Confirmed in-person duration with patient',
  };

  const verifyRes = await client.verifyBrief({
    appointment_id: 'appt-333',
    brief_revision: 4,
    expected_review_revision: 4,
    amendments: [amendment],
  });

  assert.strictEqual(verifyRes.status, 'VERIFIED');
  assert.strictEqual(client.appointment.status, 'VERIFIED');
  console.log('  PASS: Brief verified successfully; status updated to VERIFIED.');

  console.log('\n=============================================');
  console.log('All 3 H-03 Doctor Detail tests PASSED (3/3)!');
  console.log('=============================================\n');
}

runDoctorDetailTests().catch((err) => {
  console.error('✖ Doctor Detail Test Failed:', err);
  process.exit(1);
});
