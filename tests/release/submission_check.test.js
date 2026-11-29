/**
 * MediBrief AI - Submission Material Validation Test Suite (H-06)
 * Validates presence, formatting, and completeness of submission materials
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '../../');

function checkSubmissionArtifacts() {
  console.log('--- Starting Submission Material Validation (H-06) ---');

  const requiredFiles = [
    { relPath: 'README.md', minBytes: 1000, keywords: ['MediBrief AI', 'Quickstart', 'Docker'] },
    { relPath: 'docs/pitch-deck.md', minBytes: 800, keywords: ['Problem Statement', 'Solution', 'Market Opportunity'] },
    { relPath: 'docs/submission.md', minBytes: 800, keywords: ['Demo Video Script', 'Feature Matrix', 'Team Roles'] },
    { relPath: 'docs/architecture.md', minBytes: 500, keywords: ['Architecture', 'Ownership'] },
    { relPath: 'docs/api-contract.md', minBytes: 500, keywords: ['API', 'Contract'] },
    { relPath: 'docs/release-verification.md', minBytes: 500, keywords: ['Release Verification', 'Docker'] },
  ];

  for (const artifact of requiredFiles) {
    const fullPath = path.join(ROOT_DIR, artifact.relPath);
    assert.ok(fs.existsSync(fullPath), `Artifact missing: ${artifact.relPath}`);

    const stat = fs.statSync(fullPath);
    assert.ok(
      stat.size >= artifact.minBytes,
      `Artifact ${artifact.relPath} size (${stat.size} bytes) below required minimum (${artifact.minBytes} bytes)`
    );

    const content = fs.readFileSync(fullPath, 'utf8');
    for (const kw of artifact.keywords) {
      assert.ok(
        content.includes(kw),
        `Artifact ${artifact.relPath} missing expected keyword: "${kw}"`
      );
    }
    console.log(`  ✓ Verified ${artifact.relPath} (${stat.size} bytes)`);
  }

  console.log('\n=============================================');
  console.log('All Submission Material Checks PASSED (6/6)!');
  console.log('=============================================\n');
}

try {
  checkSubmissionArtifacts();
} catch (err) {
  console.error('✖ Submission Material Check Failed:', err);
  process.exit(1);
}
