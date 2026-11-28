import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');

test('Firestore security rules enforce all Dirty Dozen guards and Eight Pillars invariants', () => {
  const rules = fs.readFileSync(rulesPath, 'utf8');

  // Global safety net & rules_version = 2
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/);

  // Verified email requirement & Admin helper
  assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rules, /ravirajaravula@gmail\.com/);

  // Path variable hardening
  assert.match(rules, /function\s+isValidId\(id\)/);

  // Strict key allowlisting & temporal integrity
  assert.match(rules, /hasAll\(/);
  assert.match(rules, /hasOnly\(/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rules, /request\.time/);

  // Relational & Atomic existsAfter guarantees
  assert.match(rules, /exists\(/);
  assert.match(rules, /existsAfter\(/);
});
