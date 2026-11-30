// Exercise real recording, codec conversion and Whisper inference with a synthetic microphone.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright-core');

const base = process.env.MEDIBRIEF_TEST_URL || 'http://127.0.0.1:3000';
const narration = path.resolve(__dirname, '../../backend/app/narration');
const phrase = path.join(narration, fs.readdirSync(narration).find(name => name.startsWith('q-chief-complaint-')));

test('a recorded answer becomes editable text and preserves its voice source', async t => {
  const browser = await chromium.launch({ channel: 'chrome', args: [
    '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
    '--use-file-for-fake-audio-capture=' + phrase,
  ] });
  t.after(() => browser.close());
  const context = await browser.newContext({ permissions: ['microphone'] });
  const page = await context.newPage();
  const api = base + '/api/v1';
  await page.request.post(api + '/staff/login', { data: { code: process.env.STAFF_DEMO_CODE || 'demo-staff-123' } });
  const appointment = await (await page.request.post(api + '/staff/appointments', { data: {} })).json();
  const session = await page.request.post(api + '/patient/session', { data: {
    token: appointment.token, language: 'en-IN', notice_accepted: true, voice_consent: true, staff_alert_consent: false,
  } });
  assert.ok(session.ok());
  await page.goto(base + '/patient/intake');

  const spoken = page.waitForResponse(r => r.url().includes('/voice/questions/'));
  await page.getByRole('button', { name: 'Read question aloud' }).click();
  assert.deepEqual(await (await spoken).body(), fs.readFileSync(phrase));
  await page.getByRole('button', { name: 'Stop reading' }).click();

  await page.getByRole('button', { name: 'Speak an answer' }).click();
  const stop = page.getByRole('button', { name: 'Stop recording' });
  await stop.waitFor();
  // The fake microphone plays this three-second question in real time.
  await new Promise(resolve => setTimeout(resolve, 4200));
  await stop.click();
  await page.waitForFunction(() => /help with today/i.test(document.querySelector('textarea')?.value ?? ''), null, { timeout: 90000 });
  const saved = page.waitForRequest(r => r.url().endsWith('/patient/messages'));
  await page.getByRole('button', { name: 'Save answer' }).click();
  assert.equal((await saved).postDataJSON().input_mode, 'voice');
  await page.waitForFunction(() => !document.querySelector('textarea')?.value);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Blocked', 'NotAllowedError'); };
  });
  await page.getByRole('button', { name: 'Speak an answer' }).click();
  await page.getByLabel('Use an audio recording').setInputFiles(phrase);
  await page.waitForFunction(() => /help with today/i.test(document.querySelector('textarea')?.value ?? ''), null, { timeout: 90000 });
});
