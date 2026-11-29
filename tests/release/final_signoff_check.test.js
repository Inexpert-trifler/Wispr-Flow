/**
 * MediBrief AI - Master Release Signoff Validation Suite (H-07)
 * Executes all component test suites to guarantee 100% release readiness.
 */

const { execSync } = require('child_process');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '../../');

function runCommand(command, description) {
  console.log(`▶ Executing: ${description} (${command})`);
  try {
    const output = execSync(command, { cwd: ROOT_DIR, encoding: 'utf8' });
    console.log(`  ✓ ${description} PASSED.`);
    return output;
  } catch (err) {
    console.error(`✖ ${description} FAILED with exit code ${err.status}`);
    console.error(err.stdout || err.stderr || err.message);
    throw err;
  }
}

function runMasterSignoff() {
  console.log('================================================================');
  console.log('  MediBrief AI - Master Release Signoff Suite (H-07)');
  console.log('================================================================\n');

  runCommand('node tests/release/submission_check.test.js', 'H-06 Submission Check');
  runCommand('node tests/release/smoke_verification.test.js', 'H-05 Smoke Verification');
  runCommand('node tests/e2e/shared_integration.test.js', 'H-04 E2E Shared Integration');
  runCommand('node frontend/src/features/doctor/tests/doctor_queue.test.js', 'H-02 Doctor Queue');
  runCommand('node frontend/src/features/doctor/tests/doctor_detail.test.js', 'H-03 Doctor Detail');
  runCommand('node frontend/src/features/patient/tests/run_all_tests.js', 'S-01..06 Patient Flow');

  console.log('\n================================================================');
  console.log('  ALL MASTER RELEASE TEST SUITES PASSED (100% VERIFIED)!');
  console.log('================================================================\n');
}

try {
  runMasterSignoff();
} catch (err) {
  process.exit(1);
}
