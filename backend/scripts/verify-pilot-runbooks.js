#!/usr/bin/env node
'use strict';

/**
 * verify-pilot-runbooks.js
 *
 * Dependency-free verification script for the pilot runbook documentation.
 *
 * Asserts that the four pilot runbook docs exist and contain the required
 * sections (coordinator/participant responsibilities, completion point,
 * wallet safety, privacy/data minimization, dispute escalation, and a
 * pilot-ready checklist), and that the implementation anchors referenced by
 * the runbooks still exist in the codebase.
 *
 * Exits non-zero on failure so it can serve as pilot-ready verification
 * evidence and regression coverage that the documented behavior remains
 * present.
 *
 * Usage:
 *   node backend/scripts/verify-pilot-runbooks.js
 */

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..', '..');

const RUNBOOKS = [
  {
    name: 'First funded trade facilitator checklist',
    file: path.join(REPO_ROOT, 'docs', 'pilot', 'first-funded-trade-checklist.md'),
  },
  {
    name: 'Farmer and buyer role training session',
    file: path.join(REPO_ROOT, 'docs', 'pilot', 'farmer-buyer-training.md'),
  },
  {
    name: 'Regional produce onboarding template',
    file: path.join(REPO_ROOT, 'docs', 'pilot', 'regional-produce-onboarding.md'),
  },
  {
    name: 'Pilot settlement reconciliation cadence',
    file: path.join(REPO_ROOT, 'docs', 'pilot', 'settlement-reconciliation-cadence.md'),
  },
];

/**
 * Required sections. Each entry has a human-readable label and a list of
 * case-insensitive patterns; at least one pattern must match for the section
 * to be considered present.
 */
const REQUIRED_SECTIONS = [
  {
    label: 'coordinator/participant responsibilities',
    patterns: [/coordinator/i, /participant/i, /responsibilit/i],
  },
  {
    label: 'completion point',
    patterns: [/completion point/i, /workflow is complete/i, /definition of done/i, /complete when/i],
  },
  {
    label: 'wallet safety',
    patterns: [/wallet safety/i, /wallet/i],
  },
  {
    label: 'privacy/data minimization',
    patterns: [/privacy/i, /data minimization/i, /minimi[sz]e/i],
  },
  {
    label: 'dispute escalation',
    patterns: [/dispute/i, /escalat/i],
  },
  {
    label: 'pilot-ready checklist',
    patterns: [/checklist/i, /\[ \]/],
  },
];

/**
 * Implementation anchors that the runbooks reference. Each anchor is a
 * symbol name that must still appear somewhere under backend/src (or the
 * configured search roots). This guards against documentation drifting away
 * from the code it describes.
 */
const IMPLEMENTATION_ANCHORS = [
  'PilotTradeCapService',
  'TradeTemplateService',
  'dailyReconciliation',
  'treasuryReconciliation',
  'streamReconciliation',
  'payoutIntent',
  'DisputeService',
  'mediatorQuorum',
];

const SEARCH_ROOTS = [
  path.join(REPO_ROOT, 'backend', 'src'),
  path.join(REPO_ROOT, 'backend', 'lib'),
  path.join(REPO_ROOT, 'src'),
];

const SEARCH_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);

const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.next']);

function readFileSafe(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    return null;
  }
}

function collectSourceFiles(root, out) {
  let entries;
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch (err) {
    return;
  }
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const fullPath = path.join(root, entry.name);
    if (entry.isDirectory()) {
      collectSourceFiles(fullPath, out);
    } else if (entry.isFile() && SEARCH_EXTENSIONS.has(path.extname(entry.name))) {
      out.push(fullPath);
    }
  }
}

function buildAnchorIndex() {
  const files = [];
  for (const root of SEARCH_ROOTS) {
    collectSourceFiles(root, files);
  }
  const index = new Map();
  for (const anchor of IMPLEMENTATION_ANCHORS) {
    index.set(anchor, []);
  }
  for (const file of files) {
    const content = readFileSafe(file);
    if (!content) continue;
    for (const anchor of IMPLEMENTATION_ANCHORS) {
      if (content.includes(anchor)) {
        index.get(anchor).push(path.relative(REPO_ROOT, file));
      }
    }
  }
  return index;
}

function checkRunbook(runbook, failures) {
  const content = readFileSafe(runbook.file);
  if (content === null) {
    failures.push(`Missing runbook: ${runbook.name} (expected at ${path.relative(REPO_ROOT, runbook.file)})`);
    return;
  }

  for (const section of REQUIRED_SECTIONS) {
    const found = section.patterns.some((pattern) => pattern.test(content));
    if (!found) {
      failures.push(
        `Runbook "${runbook.name}" is missing required section: ${section.label}`
      );
    }
  }
}

function main() {
  const failures = [];

  for (const runbook of RUNBOOKS) {
    checkRunbook(runbook, failures);
  }

  const anchorIndex = buildAnchorIndex();
  for (const anchor of IMPLEMENTATION_ANCHORS) {
    const matches = anchorIndex.get(anchor) || [];
    if (matches.length === 0) {
      failures.push(`Implementation anchor not found in source: ${anchor}`);
    }
  }

  if (failures.length > 0) {
    console.error('Pilot runbook verification FAILED:');
    for (const failure of failures) {
      console.error(`  - ${failure}`);
    }
    process.exit(1);
  }

  console.log('Pilot runbook verification passed.');
  console.log(`  Runbooks checked: ${RUNBOOKS.length}`);
  console.log(`  Required sections per runbook: ${REQUIRED_SECTIONS.length}`);
  console.log(`  Implementation anchors verified: ${IMPLEMENTATION_ANCHORS.length}`);
}

main();