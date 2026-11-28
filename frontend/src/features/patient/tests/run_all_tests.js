/**
 * MediBrief AI - Comprehensive Patient Feature Test Runner
 * Executes all unit and integration test suites:
 * 1. S-01: Onboarding, Language Selection & Synthetic Notice
 * 2. S-02: Speech Recognition, Speech Synthesis & Intake Flow
 * 3. S-03: Summary Narrative, Field Corrections & Document Uploader
 * 4. S-04: Confirmation, Consented Sharing, Idempotency & Withdrawal
 * 5. S-05: Full End-to-End Canonical Acceptance Scenario
 * 6. S-06: Kannada Native/Transliterated & Accent Resilience
 */

const { execSync } = require('child_process');
const path = require('path');

const TEST_FILES = [
  'onboarding.test.js',
  'voice.test.js',
  'summary_documents.test.js',
  'consent_safety.test.js',
  'patient_integration.test.js',
  'kannada_accent.test.js',
];

console.log('===========================================================');
console.log('  Running Complete Patient Feature Test Suite (S-01 to S-06)');
console.log('===========================================================\n');

let totalPassed = 0;
let totalFailed = 0;

for (const file of TEST_FILES) {
  const filePath = path.join(__dirname, file);
  console.log(`▶ Executing: ${file}`);
  try {
    const output = execSync(`node "${filePath}"`, { encoding: 'utf-8' });
    console.log(output);
    totalPassed++;
  } catch (err) {
    console.error(`✖ Test failed in ${file}:\n`, err.stdout || err.message);
    totalFailed++;
  }
}

console.log('===========================================================');
console.log(`Final Test Summary: ${totalPassed} Passed, ${totalFailed} Failed`);
console.log('===========================================================');

if (totalFailed > 0) {
  process.exit(1);
}
