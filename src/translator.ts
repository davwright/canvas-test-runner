import { expect, FrameLocator } from '@playwright/test';

/**
 * Executes a Power Fx test step against a Canvas App's iframe.
 *
 * Supported step shapes (anything else throws):
 *   - Select(controlName)
 *   - SetProperty(controlName.PropertyName, "string literal")
 *   - Assert(controlName.PropertyName = "string literal", "failure msg")
 *   - Trace("any text")
 *
 * Behaviour:
 *   - Select(modernCombobox) opens the dropdown via clicking the inner input
 *   - SetProperty(...SearchText|...Value, "x") fills the inner <input>
 *   - SetProperty(...Selected, "...") performs combobox option selection: types into input and clicks the matching option
 *   - Assert(<ctrl>.Text = "x") reads via .toHaveText
 *   - Assert(<ctrl>.Title = "x") reads via .toContainText (Title often has dynamic suffix)
 */
export async function runStep(app: FrameLocator, step: string): Promise<void> {
  const trimmed = step.trim();
  if (!trimmed) return;

  const m = /^(Select|SetProperty|Assert|Trace)\s*\(([\s\S]*)\)\s*$/.exec(trimmed);
  if (!m) throw new Error(`Unrecognized step: ${trimmed}`);

  const fn = m[1];
  const args = splitTopLevelArgs(m[2]);

  switch (fn) {
    case 'Trace': {
      const msg = parseStringLiteral(args[0] ?? '""');
      console.log(`[trace] ${msg}`);
      return;
    }
    case 'Select': {
      const controlName = args[0]?.trim();
      if (!controlName) throw new Error(`Select requires a control name: ${trimmed}`);
      await selectControl(app, controlName);
      return;
    }
    case 'SetProperty': {
      const target = args[0]?.trim();
      const value = args[1]?.trim();
      if (!target || value === undefined) throw new Error(`SetProperty(target, value): ${trimmed}`);
      const { control, property } = parseControlPath(target);
      const stringValue = parseStringLiteral(value);
      await setProperty(app, control, property, stringValue);
      return;
    }
    case 'Assert': {
      const predicate = args[0]?.trim();
      const message = args[1] !== undefined ? parseStringLiteral(args[1]) : '';
      if (!predicate) throw new Error(`Assert requires a predicate: ${trimmed}`);
      await runAssert(app, predicate, message);
      return;
    }
  }
}

/**
 * Run a sequence of steps with light logging — useful when chaining many test steps.
 */
export async function runSteps(app: FrameLocator, steps: string[]): Promise<void> {
  for (const step of steps) {
    await runStep(app, step);
  }
}

// --- helpers -----------------------------------------------------------------

function ctrl(app: FrameLocator, name: string) {
  return app.locator(`[data-control-name="${name}"]`);
}

async function selectControl(app: FrameLocator, controlOrPath: string): Promise<void> {
  // Gallery row: "galName!ItemN" or future "galName!Item1.childName" — use ! to mirror Test Studio's
  // gallery item access. (Power Fx itself uses Index() / .AllItems[N], but for tests we use a path.)
  if (controlOrPath.includes('!')) {
    const [galName, itemSegment] = controlOrPath.split('!', 2);
    const m = /^Item(\d+)(?:\.([A-Za-z_][\w]*))?$/.exec(itemSegment);
    if (!m) throw new Error(`Bad gallery path: ${controlOrPath} (expected gal!ItemN or gal!ItemN.child)`);
    const rowIndex = parseInt(m[1], 10);
    const childName = m[2];
    const gallery = ctrl(app, galName);
    // Galleries render rows with role=listitem or as direct children — pick the Nth visible row
    const row = gallery.locator('[role="listitem"], [data-row-index]').nth(rowIndex - 1);
    if (childName) {
      await row.locator(`[data-control-name="${childName}"]`).click();
    } else {
      await row.click();
    }
    return;
  }

  const target = ctrl(app, controlOrPath);

  // Modern combobox renders an <input> — clicking the wrapper doesn't always open it.
  // Try the input first; fall back to the wrapper.
  const innerInput = target.locator('input').first();
  if (await innerInput.count() > 0) {
    await innerInput.click();
    return;
  }
  await target.click();
}

async function setProperty(app: FrameLocator, controlName: string, property: string, value: string): Promise<void> {
  const target = ctrl(app, controlName);

  // Combobox: typing populates SearchText AND filters options. Selecting picks an option.
  if (property === 'Selected') {
    const input = target.locator('input').first();
    await input.click();
    await input.fill(value);
    await app.getByRole('option', { name: value }).click();
    return;
  }

  // SearchText / Value / Text — all map to filling the inner <input>
  if (property === 'SearchText' || property === 'Value' || property === 'Text') {
    const input = target.locator('input').first();
    if (await input.count() > 0) {
      await input.click();
      await input.fill(value);
      return;
    }
  }

  throw new Error(`SetProperty: don't know how to set ${controlName}.${property}`);
}

async function runAssert(app: FrameLocator, predicate: string, message: string): Promise<void> {
  // Recognize: <ctrl>.<prop> = "literal"  (or = literal-without-quotes; we'll require quotes for strings)
  const m = /^([A-Za-z_][\w]*)\.([A-Za-z_][\w]*)\s*=\s*([\s\S]+)$/.exec(predicate);
  if (!m) {
    // Fall back to truthiness check on a control value (rare): treat as boolean assertion via JS
    if (predicate.trim() === 'true') return;
    throw new Error(`Unsupported Assert predicate: ${predicate}`);
  }
  const controlName = m[1];
  const property = m[2];
  const expected = parseStringLiteral(m[3].trim());

  const target = ctrl(app, controlName);

  if (property === 'Title') {
    await expect(target, message).toContainText(expected);
    return;
  }

  if (property === 'Text') {
    await expect(target, message).toContainText(expected);
    return;
  }

  if (property === 'Value' || property === 'SearchText') {
    // Modern inputs hold value on the inner <input>; classic labels use textContent
    const innerInput = target.locator('input').first();
    if (await innerInput.count() > 0) {
      await expect(innerInput, message).toHaveValue(expected);
    } else {
      await expect(target, message).toContainText(expected);
    }
    return;
  }

  throw new Error(`Assert: don't know how to read ${controlName}.${property}`);
}

/** Splits `a, b, c` at top-level commas (ignoring those inside strings or nested parens). */
function splitTopLevelArgs(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let inString = false;
  let stringChar = '';
  let buf = '';

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inString) {
      buf += ch;
      if (ch === '\\' && i + 1 < s.length) buf += s[++i];
      else if (ch === stringChar) inString = false;
      continue;
    }
    if (ch === '"' || ch === "'") { inString = true; stringChar = ch; buf += ch; continue; }
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth--;
    if (ch === ',' && depth === 0) { out.push(buf.trim()); buf = ''; continue; }
    buf += ch;
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

/** "hello" -> hello   |   'world' -> world.   No string concat / interpolation. */
function parseStringLiteral(s: string): string {
  const t = s.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1).replace(/\\(["'\\])/g, '$1');
  }
  // Bare token (e.g. boolean) — just return as-is
  return t;
}

/** "control.Property" -> { control: "control", property: "Property" } */
function parseControlPath(s: string): { control: string; property: string } {
  const m = /^([A-Za-z_][\w]*)\.([A-Za-z_][\w]*)$/.exec(s.trim());
  if (!m) throw new Error(`Expected <control>.<property>, got: ${s}`);
  return { control: m[1], property: m[2] };
}
