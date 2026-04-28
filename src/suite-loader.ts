import * as fs from 'fs';
import * as YAML from 'yaml';

export interface TestCase {
  name: string;
  description: string;
  /** Each entry is one Power Fx statement (no trailing semicolon, no leading `=`) */
  steps: string[];
}

export interface TestSuite {
  name: string;
  description: string;
  appLogicalName: string;
  cases: TestCase[];
}

/**
 * Parses a Test Studio Suite-X.fx.yaml file.
 *
 * The file shape is:
 * ```yaml
 * testSuite:
 *   testSuiteName: ...
 *   testCases:
 *   - testCaseName: ...
 *     testSteps: |
 *       =
 *       Step1(...);
 *       Step2(...)
 * ```
 *
 * `testSteps` is a single multi-line Power Fx block, statements separated by `;`.
 */
export function loadSuite(filePath: string): TestSuite {
  const raw = fs.readFileSync(filePath, 'utf8');
  const doc = YAML.parse(raw);
  const ts = doc?.testSuite;
  if (!ts) throw new Error(`${filePath}: missing 'testSuite' root`);

  const cases: TestCase[] = (ts.testCases ?? []).map((c: any, i: number) => {
    if (!c.testCaseName) throw new Error(`${filePath}: testCases[${i}] has no testCaseName`);
    return {
      name: c.testCaseName,
      description: c.testCaseDescription ?? '',
      steps: parseSteps(c.testSteps ?? ''),
    };
  });

  return {
    name: ts.testSuiteName ?? 'Suite',
    description: ts.testSuiteDescription ?? '',
    appLogicalName: ts.appLogicalName ?? '',
    cases,
  };
}

/**
 * Splits a Power Fx step block into individual statements.
 *
 * The block looks like:
 * ```
 * =
 * Step1(...);
 * Step2(arg, "x; not a separator");
 * Step3(...)
 * ```
 *
 * We:
 *  - drop the leading `=` and any leading/trailing whitespace
 *  - split on top-level `;` (respecting nesting and string literals)
 *  - trim and drop empties
 */
export function parseSteps(block: string): string[] {
  let s = block.trim();
  if (s.startsWith('=')) s = s.slice(1).trim();
  if (!s) return [];

  const out: string[] = [];
  let depth = 0;        // paren/brace/bracket nesting
  let inString = false;
  let stringChar = '';
  let buf = '';

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];

    if (inString) {
      buf += ch;
      if (ch === '\\' && i + 1 < s.length) {
        buf += s[++i];
      } else if (ch === stringChar) {
        inString = false;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      inString = true;
      stringChar = ch;
      buf += ch;
      continue;
    }

    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth--;

    if (ch === ';' && depth === 0) {
      const stmt = buf.trim();
      if (stmt) out.push(stmt);
      buf = '';
      continue;
    }

    buf += ch;
  }

  const last = buf.trim();
  if (last) out.push(last);

  return out;
}
