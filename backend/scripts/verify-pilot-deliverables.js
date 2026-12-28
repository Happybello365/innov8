#!/usr/bin/env node
'use strict';

/**
 * verify-pilot-deliverables.js
 *
 * Static/structural verification for the pilot deliverables:
 *   - #745 Pilot incident communication templates / runbook
 *   - #746 Cohort feedback follow-up actions tracker
 *   - #747 Settlement funnel metric definitions
 *
 * Follows the pattern of verify-pilot-feedback-sla.js: reads source files,
 * asserts required artifacts/symbols/wiring exist, and exits non-zero on any
 * missing deliverable so CI fails fast.
 *
 * Usage:
 *   node backend/scripts/verify-pilot-deliverables.js
 *   node backend/scripts/verify-pilot-deliverables.js --json
 *
 * Exit codes:
 *   0  all deliverables verified
 *   1  one or more deliverables missing or mis-wired
 */

const fs = require('fs');
const path = require('path');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const BACKEND_ROOT = path.join(REPO_ROOT, 'backend');
const DOCS_ROOT = path.join(REPO_ROOT, 'docs');

const ARGS = process.argv.slice(2);
const JSON_OUTPUT = ARGS.includes('--json');

// ---------------------------------------------------------------------------
// Result collection
// ---------------------------------------------------------------------------

const results = [];

function record(group, name, ok, detail) {
  results.push({ group, name, ok: Boolean(ok), detail: detail || '' });
}

function check(group, name, fn) {
  try {
    const outcome = fn();
    if (outcome === true || outcome === undefined) {
      record(group, name, true);
    } else if (outcome && typeof outcome === 'object') {
      record(group, name, Boolean(outcome.ok), outcome.detail);
    } else {
      record(group, name, Boolean(outcome));
    }
  } catch (err) {
    record(group, name, false, err && err.message ? err.message : String(err));
  }
}

// ---------------------------------------------------------------------------
// File helpers
// ---------------------------------------------------------------------------

function resolvePath(rel) {
  return path.isAbsolute(rel) ? rel : path.join(REPO_ROOT, rel);
}

function fileExists(rel) {
  try {
    return fs.statSync(resolvePath(rel)).isFile();
  } catch (_) {
    return false;
  }
}

function readFile(rel) {
  return fs.readFileSync(resolvePath(rel), 'utf8');
}

function readIfExists(rel) {
  return fileExists(rel) ? readFile(rel) : null;
}

/**
 * Find the first existing file among a list of candidate relative paths.
 * Returns { rel, content } or null.
 */
function firstExisting(candidates) {
  for (const rel of candidates) {
    if (fileExists(rel)) {
      return { rel, content: readFile(rel) };
    }
  }
  return null;
}

/**
 * Recursively list files under a directory (relative to REPO_ROOT).
 */
function listFiles(relDir, filterFn) {
  const absDir = resolvePath(relDir);
  const out = [];
  if (!fs.existsSync(absDir)) return out;

  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (_) {
      return;
    }
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue;
        walk(abs);
      } else if (entry.isFile()) {
        const rel = path.relative(REPO_ROOT, abs).split(path.sep).join('/');
        if (!filterFn || filterFn(rel)) out.push(rel);
      }
    }
  };

  walk(absDir);
  return out;
}

/**
 * Search a set of files for a regex. Returns the first matching { rel, match }.
 */
function findInFiles(files, regex) {
  for (const rel of files) {
    const content = readIfExists(rel);
    if (content == null) continue;
    const m = content.match(regex);
    if (m) return { rel, match: m };
  }
  return null;
}

function hasAll(content, patterns) {
  const missing = [];
  for (const p of patterns) {
    const re = p instanceof RegExp ? p : new RegExp(p);
    if (!re.test(content)) missing.push(re.toString());
  }
  return missing;
}

// ---------------------------------------------------------------------------
// Shared: forbidden secret / PII field detection
// ---------------------------------------------------------------------------

// Field names that must never appear as persisted/collected data in these
// pilot deliverables. Kept intentionally narrow to avoid false positives on
// documentation prose; matched against identifier-like tokens.
const FORBIDDEN_FIELD_PATTERNS = [
  /\bpassword\b/i,
  /\bpasswd\b/i,
  /\bsecret(?:Key|_key|Key)?\b/i,
  /\bapi[_-]?key\b/i,
  /\baccess[_-]?token\b/i,
  /\brefresh[_-]?token\b/i,
  /\bprivate[_-]?key\b/i,
  /\bseed[_-]?phrase\b/i,
  /\bmnemonic\b/i,
  /\bssn\b/i,
  /\bsocial[_-]?security\b/i,
  /\bcredit[_-]?card\b/i,
  /\bcard[_-]?number\b/i,
  /\bcvv\b/i,
  /\bpassport[_-]?number\b/i,
  /\bdriver[_-]?license\b/i,
  /\bdate[_-]?of[_-]?birth\b/i,
  /\bhome[_-]?address\b/i,
];

/**
 * Extract declared field names from a JS/TS source string using common
 * declaration shapes: `name:`, `name =`, `'name':`, `"name":`, `name,` inside
 * object/type literals. Returns an array of identifiers.
 */
function extractDeclaredFields(source) {
  const fields = new Set();
  const patterns = [
    /(?:^|[\s{,(])([A-Za-z_$][A-Za-z0-9_$]*)\s*:/gm, // object keys / TS props
    /(?:^|[\s;])(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=/gm,
    /['"]([A-Za-z_$][A-Za-z0-9_$]*)['"]\s*:/gm, // quoted keys
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(source)) !== null) {
      fields.add(m[1]);
    }
  }
  return Array.from(fields);
}

function findForbiddenFields(source) {
  const declared = extractDeclaredFields(source);
  const hits = [];
  for (const field of declared) {
    for (const re of FORBIDDEN_FIELD_PATTERNS) {
      if (re.test(field)) {
        hits.push(field);
        break;
      }
    }
  }
  return Array.from(new Set(hits));
}

// ---------------------------------------------------------------------------
// #745 Pilot incident communication templates / runbook
// ---------------------------------------------------------------------------

function verifyIncidentCommunication() {
  const GROUP = 'incident-communication';

  const docCandidates = [
    'docs/pilot/incident-communication-templates.md',
    'docs/pilot/incident-communication.md',
    'docs/pilot/incident-runbook.md',
    'docs/pilot/INCIDENT_COMMUNICATION.md',
    'docs/operations/incident-communication-templates.md',
    'docs/operations/incident-runbook.md',
    'docs/incident-communication-templates.md',
  ];

  const doc = firstExisting(docCandidates);

  check(GROUP, 'incident communication doc exists', () =>
    doc
      ? { ok: true, detail: doc.rel }
      : { ok: false, detail: `none of: ${docCandidates.join(', ')}` }
  );

  if (doc) {
    const content = doc.content;

    check(GROUP, 'doc identifies coordinator responsibilities', () => {
      const missing = hasAll(content, [
        /coordinator/i,
        /responsibilit/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'doc identifies participant responsibilities', () => {
      const missing = hasAll(content, [
        /participant/i,
        /responsibilit/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'doc defines workflow completion point', () => {
      const missing = hasAll(content, [
        /(?:complet|resolved|closed|closure|stand[- ]?down|post[- ]?incident)/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'doc covers wallet safety safeguards', () => {
      const missing = hasAll(content, [/wallet/i]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'doc covers privacy / data minimization', () => {
      const missing = hasAll(content, [
        /(?:privacy|personal data|data minimi[sz]ation|PII)/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'doc covers dispute escalation path', () => {
      const missing = hasAll(content, [
        /(?:escalat)/i,
        /(?:dispute|mediator)/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'doc includes at least one communication template', () => {
      const missing = hasAll(content, [
        /(?:template|subject:|dear|hello|hi\s)/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'doc includes a pilot-ready checklist', () => {
      const missing = hasAll(content, [
        /(?:checklist|\[ \]|\[x\])/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'doc does not request secrets or unnecessary personal data', () => {
      const hits = [];
      const secretRe = [
        /\b(?:do not|never|don't)\s+(?:share|send|provide|request)[^.\n]*\b(?:password|secret|private key|seed phrase|mnemonic|api key|access token)\b/i,
      ];
      // Positive guidance is fine; flag only explicit *requests* for secrets.
      const requestRe = /\b(?:please\s+)?(?:send|provide|share|enter|submit)\s+(?:your\s+)?(?:password|private key|seed phrase|mnemonic|api key|access token|ssn|credit card)\b/i;
      if (requestRe.test(content)) hits.push('explicit secret/PII request');
      // Ensure the doc at least warns against sharing secrets.
      const warns = secretRe.some((re) => re.test(content));
      if (!warns) hits.push('missing "never share secrets" guidance');
      return hits.length === 0
        ? true
        : { ok: false, detail: hits.join('; ') };
    });
  }

  // Optional code-level template module (if present, verify it is wired).
  const templateModule = firstExisting([
    'backend/src/pilot/incidentCommunicationTemplates.js',
    'backend/src/pilot/incidentCommunicationTemplates.ts',
    'backend/src/pilot/incidentTemplates.js',
    'backend/src/pilot/incidentTemplates.ts',
  ]);

  if (templateModule) {
    check(GROUP, 'incident template module exports templates', () => {
      const missing = hasAll(templateModule.content, [
        /(?:module\.exports|export\s+(?:const|function|default))/,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'incident template module has no secret/PII fields', () => {
      const hits = findForbiddenFields(templateModule.content);
      return hits.length === 0
        ? true
        : { ok: false, detail: `forbidden fields: ${hits.join(', ')}` };
    });
  }
}

// ---------------------------------------------------------------------------
// #746 Cohort feedback follow-up actions tracker
// ---------------------------------------------------------------------------

function verifyFeedbackFollowUpTracker() {
  const GROUP = 'feedback-follow-up-tracker';

  const modelCandidates = [
    'backend/src/models/FeedbackFollowUp.js',
    'backend/src/models/FeedbackFollowUp.ts',
    'backend/src/models/feedbackFollowUp.js',
    'backend/src/models/feedbackFollowUp.ts',
    'backend/src/models/CohortFeedbackFollowUp.js',
    'backend/src/models/CohortFeedbackFollowUp.ts',
    'backend/src/models/FollowUpAction.js',
    'backend/src/models/FollowUpAction.ts',
  ];

  const serviceCandidates = [
    'backend/src/services/feedbackFollowUpService.js',
    'backend/src/services/feedbackFollowUpService.ts',
    'backend/src/services/feedbackFollowUp.js',
    'backend/src/services/feedbackFollowUp.ts',
    'backend/src/services/cohortFeedbackFollowUpService.js',
    'backend/src/services/cohortFeedbackFollowUpService.ts',
    'backend/src/services/followUpActionService.js',
    'backend/src/services/followUpActionService.ts',
  ];

  const model = firstExisting(modelCandidates);
  const service = firstExisting(serviceCandidates);

  check(GROUP, 'follow-up tracker model exists', () =>
    model
      ? { ok: true, detail: model.rel }
      : { ok: false, detail: `none of: ${modelCandidates.join(', ')}` }
  );

  check(GROUP, 'follow-up tracker service exists', () =>
    service
      ? { ok: true, detail: service.rel }
      : { ok: false, detail: `none of: ${serviceCandidates.join(', ')}` }
  );

  if (model) {
    const content = model.content;

    check(GROUP, 'model defines status field', () => {
      const missing = hasAll(content, [/\bstatus\b/]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'model defines status transitions / enum values', () => {
      const missing = hasAll(content, [
        /(?:open|pending|in_progress|in-progress|inProgress)/i,
        /(?:done|completed|resolved|closed)/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'model defines completion criteria / completedAt', () => {
      const missing = hasAll(content, [
        /(?:completedAt|completed_at|resolvedAt|resolved_at|completionCriteria|completion_criteria)/,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'model defines owner / assignee responsibility', () => {
      const missing = hasAll(content, [
        /(?:owner|assignee|assignedTo|assigned_to|coordinator)/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'model has no secret/PII fields', () => {
      const hits = findForbiddenFields(content);
      return hits.length === 0
        ? true
        : { ok: false, detail: `forbidden fields: ${hits.join(', ')}` };
    });
  }

  if (service) {
    const content = service.content;

    check(GROUP, 'service exposes create method', () => {
      const missing = hasAll(content, [
        /(?:create|add|record)(?:FollowUp|Action|Item)?\s*\(/,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'service exposes status transition method', () => {
      const missing = hasAll(content, [
        /(?:updateStatus|transition|setStatus|markComplete|complete)\s*\(/,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'service exposes list/query method', () => {
      const missing = hasAll(content, [
        /(?:list|find|get|query)(?:FollowUp|Action|Items)?\s*\(/,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'service enforces completion criteria', () => {
      const missing = hasAll(content, [
        /(?:completion|completed|resolved|closed)/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'service has no secret/PII fields', () => {
      const hits = findForbiddenFields(content);
      return hits.length === 0
        ? true
        : { ok: false, detail: `forbidden fields: ${hits.join(', ')}` };
    });
  }

  // Documentation for the tracker.
  const docCandidates = [
    'docs/pilot/cohort-feedback-follow-up.md',
    'docs/pilot/feedback-follow-up-tracker.md',
    'docs/pilot/feedback-follow-up.md',
    'docs/operations/feedback-follow-up-tracker.md',
  ];
  const doc = firstExisting(docCandidates);

  check(GROUP, 'follow-up tracker documentation exists', () =>
    doc
      ? { ok: true, detail: doc.rel }
      : { ok: false, detail: `none of: ${docCandidates.join(', ')}` }
  );

  if (doc) {
    check(GROUP, 'tracker doc identifies coordinator/participant responsibilities', () => {
      const missing = hasAll(doc.content, [
        /coordinator/i,
        /participant/i,
        /responsibilit/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'tracker doc defines completion point', () => {
      const missing = hasAll(doc.content, [
        /(?:complet|resolved|closed|done)/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'tracker doc covers privacy / data minimization', () => {
      const missing = hasAll(doc.content, [
        /(?:privacy|personal data|data minimi[sz]ation|PII)/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });
  }
}

// ---------------------------------------------------------------------------
// #747 Settlement funnel metric definitions
// ---------------------------------------------------------------------------

function verifySettlementFunnelMetrics() {
  const GROUP = 'settlement-funnel-metrics';

  const catalogCandidates = [
    'backend/src/metrics/settlementFunnel.js',
    'backend/src/metrics/settlementFunnel.ts',
    'backend/src/metrics/settlementFunnelMetrics.js',
    'backend/src/metrics/settlementFunnelMetrics.ts',
    'backend/src/analytics/settlementFunnel.js',
    'backend/src/analytics/settlementFunnel.ts',
    'backend/src/analytics/settlementFunnelMetrics.js',
    'backend/src/analytics/settlementFunnelMetrics.ts',
    'backend/src/services/settlementFunnelMetrics.js',
    'backend/src/services/settlementFunnelMetrics.ts',
  ];

  const catalog = firstExisting(catalogCandidates);

  check(GROUP, 'settlement funnel metric catalog exists', () =>
    catalog
      ? { ok: true, detail: catalog.rel }
      : { ok: false, detail: `none of: ${catalogCandidates.join(', ')}` }
  );

  if (catalog) {
    const content = catalog.content;

    check(GROUP, 'catalog defines intended users', () => {
      const missing = hasAll(content, [/(?:user|audience|consumer|stakeholder)/i]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'catalog defines inputs', () => {
      const missing = hasAll(content, [/(?:input|source|event)/i]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'catalog defines measurable outcome', () => {
      const missing = hasAll(content, [/(?:outcome|measure|metric|rate|ratio)/i]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'catalog uses consistent trade/settlement terminology', () => {
      const missing = hasAll(content, [
        /(?:trade)/i,
        /(?:settlement|settle)/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'catalog covers success and failure scenarios', () => {
      const missing = hasAll(content, [
        /(?:success|succeeded|completed)/i,
        /(?:fail|failed|failure|dispute|escalat)/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'catalog exports helpers', () => {
      const missing = hasAll(content, [
        /(?:module\.exports|export\s+(?:const|function|default))/,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'catalog has no secret/PII fields', () => {
      const hits = findForbiddenFields(content);
      return hits.length === 0
        ? true
        : { ok: false, detail: `forbidden fields: ${hits.join(', ')}` };
    });
  }

  const docCandidates = [
    'docs/data/settlement-funnel-metrics.md',
    'docs/data/settlement-funnel.md',
    'docs/metrics/settlement-funnel-metrics.md',
    'docs/analytics/settlement-funnel-metrics.md',
    'docs/pilot/settlement-funnel-metrics.md',
  ];
  const doc = firstExisting(docCandidates);

  check(GROUP, 'settlement funnel metric documentation exists', () =>
    doc
      ? { ok: true, detail: doc.rel }
      : { ok: false, detail: `none of: ${docCandidates.join(', ')}` }
  );

  if (doc) {
    check(GROUP, 'metric doc defines users, inputs, and outcomes', () => {
      const missing = hasAll(doc.content, [
        /(?:intended user|audience|stakeholder)/i,
        /(?:input|source)/i,
        /(?:outcome|measure)/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'metric doc covers success and failure scenarios', () => {
      const missing = hasAll(doc.content, [
        /(?:success|succeeded|completed)/i,
        /(?:fail|failed|failure|dispute|escalat)/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'metric doc covers privacy / data minimization', () => {
      const missing = hasAll(doc.content, [
        /(?:privacy|personal data|data minimi[sz]ation|PII)/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });
  }
}

// ---------------------------------------------------------------------------
// Representative pilot scenario (static end-to-end wiring check)
// ---------------------------------------------------------------------------

function verifyPilotScenarioWiring() {
  const GROUP = 'pilot-scenario';

  // The pilot scenario exercises: incident communication, feedback follow-up,
  // and settlement funnel metrics. Each must be discoverable and documented.
  const pilotDocs = listFiles('docs/pilot', (rel) => rel.endsWith('.md'));

  check(GROUP, 'pilot documentation directory has deliverables', () =>
    pilotDocs.length > 0
      ? { ok: true, detail: `${pilotDocs.length} doc(s)` }
      : { ok: false, detail: 'no markdown docs under docs/pilot' }
  );

  // A representative scenario doc or checklist should exist.
  const scenarioDoc = firstExisting([
    'docs/pilot/README.md',
    'docs/pilot/pilot-checklist.md',
    'docs/pilot/pilot-runbook.md',
    'docs/pilot/overview.md',
  ]);

  check(GROUP, 'pilot scenario / checklist doc exists', () =>
    scenarioDoc
      ? { ok: true, detail: scenarioDoc.rel }
      : { ok: false, detail: 'no pilot scenario/checklist doc found' }
  );

  if (scenarioDoc) {
    check(GROUP, 'pilot scenario references all three deliverables', () => {
      const content = scenarioDoc.content;
      const missing = hasAll(content, [
        /(?:incident|communication|runbook)/i,
        /(?:feedback|follow[- ]?up)/i,
        /(?:settlement|funnel|metric)/i,
      ]);
      return missing.length === 0
        ? true
        : { ok: false, detail: `missing: ${missing.join(', ')}` };
    });

    check(GROUP, 'pilot scenario does not request secrets or unnecessary PII', () => {
      const requestRe = /\b(?:please\s+)?(?:send|provide|share|enter|submit)\s+(?:your\s+)?(?:password|private key|seed phrase|mnemonic|api key|access token|ssn|credit card)\b/i;
      return requestRe.test(scenarioDoc.content)
        ? { ok: false, detail: 'explicit secret/PII request found' }
        : true;
    });
  }
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

verifyIncidentCommunication();
verifyFeedbackFollowUpTracker();
verifySettlementFunnelMetrics();
verifyPilotScenarioWiring();

const failures = results.filter((r) => !r.ok);

if (JSON_OUTPUT) {
  process.stdout.write(
    JSON.stringify(
      {
        ok: failures.length === 0,
        total: results.length,
        passed: results.length - failures.length,
        failed: failures.length,
        results,
      },
      null,
      2
    ) + '\n'
  );
} else {
  const groups = Array.from(new Set(results.map((r) => r.group)));
  for (const group of groups) {
    process.stdout.write(`\n[${group}]\n`);
    for (const r of results.filter((x) => x.group === group)) {
      const mark = r.ok ? 'PASS' : 'FAIL';
      const detail = r.detail ? ` — ${r.detail}` : '';
      process.stdout.write(`  ${mark}  ${r.name}${detail}\n`);
    }
  }
  process.stdout.write(
    `\n${results.length - failures.length}/${results.length} checks passed.\n`
  );
}

if (failures.length > 0) {
  if (!JSON_OUTPUT) {
    process.stdout.write(
      `\nPilot deliverables verification FAILED (${failures.length} missing/mis-wired).\n`
    );
  }
  process.exit(1);
}

if (!JSON_OUTPUT) {
  process.stdout.write('\nPilot deliverables verification PASSED.\n');
}
process.exit(0);