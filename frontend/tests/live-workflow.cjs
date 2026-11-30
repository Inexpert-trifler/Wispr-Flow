// Run against a local demo with Chrome installed. Each run creates one fictional visit.
const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright-core');

const base = process.env.MEDIBRIEF_TEST_URL || 'http://127.0.0.1:3000';
const button = (page, name) => page.getByRole('button', { name, exact: true });

test('a patient shares a revised brief and a physician verifies the evidence', async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const staff = await browser.newPage();
  const patient = await browser.newPage({ viewport: { width: 360, height: 800 } });
  const errors = [];
  for (const page of [staff, patient]) page.on('pageerror', error => errors.push(error.message));

  await staff.goto(base + '/doctor');
  await staff.getByLabel('Staff access code').fill(process.env.STAFF_DEMO_CODE || 'demo-staff-123');
  await button(staff, 'Sign in to workspace').click();
  const creation = staff.waitForResponse(r => r.url().endsWith('/staff/appointments') && r.request().method() === 'POST');
  await button(staff, 'Issue token').click();
  const appointment = await (await creation).json();
  const detailPath = '/doctor/patients/' + appointment.appointment_id;

  await patient.goto(await staff.getByLabel('Check-in link').inputValue());
  assert.equal(await patient.getByLabel('Appointment token').inputValue(), appointment.token);
  assert.ok(await patient.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await patient.getByLabel(/I understand and will use fictional details only/).check();
  await button(patient, 'Begin check-in').click();
  await patient.waitForURL('**/patient/intake');
  await patient.reload();

  for (const answer of ['Synthetic runny nose', 'Two days', 'Mild', 'None reported', 'None', 'None', 'None', 'No other concerns']) {
    await patient.getByLabel('Your answer').fill(answer);
    const saved = patient.waitForResponse(r => r.url().endsWith('/patient/messages'));
    await button(patient, 'Save answer').click();
    assert.ok((await saved).ok());
    await patient.waitForFunction(() => !document.querySelector('#answer-input')?.value);
  }
  await patient.waitForURL('**/patient/review');
  await button(patient, 'Edit Main concern').click();
  const editor = patient.getByRole('dialog');
  await editor.getByLabel('Your answer').fill('Synthetic sneezing');
  await editor.locator('.patient-btn-submit').click();
  await editor.waitFor({ state: 'detached' });

  const filename = 'sample-visit-note.pdf';
  await patient.locator('input[type=file]').setInputFiles(path.resolve(__dirname, '../../backend/app/db/samples', filename));
  await button(patient, 'Extract PDF text').click();
  await patient.getByText('Unverified document suggestions').waitFor();
  const detailApi = base + '/api/v1/staff/appointments/' + appointment.appointment_id;
  assert.equal((await staff.request.get(detailApi)).status(), 403);

  await button(patient, 'Confirm these details').click();
  await patient.getByLabel(/I agree to share this brief/).check();
  await button(patient, 'Share with my doctor').click();
  await patient.waitForURL('**/patient/done');
  await staff.goto(base + detailPath);
  await staff.getByRole('button', { name: 'Amend chief complaint' }).click();
  await staff.getByLabel('Amended value').fill('Fictional clarification');
  await staff.getByLabel('Reason for amendment').fill('Clarified during the synthetic visit.');
  await button(staff, 'Save amendment').click();
  const download = staff.waitForEvent('download');
  await button(staff, 'Download original').click();
  assert.equal((await download).suggestedFilename(), filename);
  await button(staff, 'Verify brief').click();
  await staff.getByRole('heading', { name: 'Review verified' }).waitFor();
  await staff.reload();
  await staff.locator('.staff-amendment').filter({ hasText: 'Fictional clarification' }).waitFor();
  assert.deepEqual(errors, []);
});
