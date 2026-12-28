const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const BACKEND = path.join(ROOT, 'backend');

const results = [];

function record(name, ok, detail) {
  results.push({ name, ok: Boolean(ok), detail: detail || '' });
}

function exists(relativePath) {
  return fs.existsSync(path.join(ROOT, relativePath));
}

function read(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
}

function checkFile(name, relativePath) {
  const ok = exists(relativePath);
  record(name, ok, ok ? relativePath : `missing: ${relativePath}`);
  return ok;
}

function checkContains(name, relativePath, needles) {
  if (!exists(relativePath)) {
    record(name, false, `missing: ${relativePath}`);
    return false;
  }
  const content = read(relativePath);
  const missing = needles.filter((needle) => !content.includes(needle));
  const ok = missing.length === 0;
  record(name, ok, ok ? relativePath : `missing in ${relativePath}: ${missing.join(', ')}`);
  return ok;
}

function findFiles(dirRelative, predicate) {
  const dir = path.join(ROOT, dirRelative);
  if (!fs.existsSync(dir)) return [];
  const found = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (predicate(full)) {
        found.push(full);
      }
    }
  };
  walk(dir);
  return found;
}

// 1. Pilot workflow service
const serviceCandidates = [
  'backend/src/services/pilot-workflows.js',
  'backend/src/services/pilot-workflow.service.js',
  'backend/src/services/pilotWorkflows.js',
];
const servicePath = serviceCandidates.find((candidate) => exists(candidate));
record(
  'Pilot workflow service exists',
  Boolean(servicePath),
  servicePath || `missing one of: ${serviceCandidates.join(', ')}`
);

if (servicePath) {
  checkContains('Pilot workflow service covers all four workflows', servicePath, [
    'consent',
    'handover',
    'escalation',
    'payout',
  ]);
  checkContains('Pilot workflow service documents completion criteria', servicePath, [
    'complete',
  ]);
}

// 2. Pilot workflow routes
const routeCandidates = [
  'backend/src/routes/pilot-workflows.js',
  'backend/src/routes/pilotWorkflows.js',
  'backend/src/routes/pilot.js',
];
const routePath = routeCandidates.find((candidate) => exists(candidate));
record(
  'Pilot workflow routes exist',
  Boolean(routePath),
  routePath || `missing one of: ${routeCandidates.join(', ')}`
);

if (routePath) {
  checkContains('Pilot workflow routes expose consent, handover, escalation, payout endpoints', routePath, [
    'consent',
    'handover',
    'escalation',
    'payout',
  ]);
}

// 3. Prisma models
const schemaPath = 'backend/prisma/schema.prisma';
if (checkFile('Prisma schema exists', schemaPath)) {
  checkContains('Prisma schema defines pilot workflow models', schemaPath, [
    'PilotConsent',
    'PilotHandover',
    'PilotEscalation',
    'PilotPayoutSurvey',
  ]);
}

// 4. Tests
const testFiles = findFiles('backend', (full) => {
  const base = path.basename(full);
  return /pilot/i.test(base) && /(test|spec)\.(js|ts)$/.test(base);
});
record(
  'Pilot workflow tests exist',
  testFiles.length > 0,
  testFiles.length > 0
    ? testFiles.map((f) => path.relative(ROOT, f)).join(', ')
    : 'no pilot test/spec files found under backend/'
);

// 5. Documentation
const docCandidates = [
  'docs/pilot-workflows.md',
  'docs/pilot/README.md',
  'docs/pilot-workflows/README.md',
  'PILOT.md',
];
const docPath = docCandidates.find((candidate) => exists(candidate));
record(
  'Pilot workflow documentation exists',
  Boolean(docPath),
  docPath || `missing one of: ${docCandidates.join(', ')}`
);

if (docPath) {
  checkContains('Pilot workflow documentation covers responsibilities and completion', docPath, [
    'coordinator',
    'participant',
    'complete',
  ]);
  checkContains('Pilot workflow documentation covers wallet, privacy, and escalation safeguards', docPath, [
    'wallet',
    'privacy',
    'escalation',
  ]);
}

// 6. Secret-like field guard in workflow schemas / service
const secretPatterns = [
  /private[_-]?key/i,
  /secret[_-]?key/i,
  /api[_-]?key/i,
  /access[_-]?token/i,
  /refresh[_-]?token/i,
  /seed[_-]?phrase/i,
  /mnemonic/i,
  /password/i,
  /passphrase/i,
];

const schemaFiles = findFiles('backend', (full) => {
  const base = path.basename(full);
  return /pilot/i.test(base) && /\.(js|ts)$/.test(base) && !/(test|spec)\.(js|ts)$/.test(base);
});

const secretHits = [];
for (const file of schemaFiles) {
  const content = fs.readFileSync(file, 'utf8');
  for (const pattern of secretPatterns) {
    if (pattern.test(content)) {
      secretHits.push(`${path.relative(ROOT, file)} matches ${pattern}`);
    }
  }
}
record(
  'Pilot workflow schemas do not request secret-like fields',
  secretHits.length === 0,
  secretHits.length === 0 ? 'no secret-like fields detected' : secretHits.join('; ')
);

// Output summary
let failed = 0;
for (const result of results) {
  const status = result.ok ? 'PASS' : 'FAIL';
  if (!result.ok) failed += 1;
  console.log(`[${status}] ${result.name}${result.detail ? ` — ${result.detail}` : ''}`);
}

console.log(`\n${results.length - failed}/${results.length} pilot workflow checks passed.`);

if (failed > 0) {
  process.exitCode = 1;
}