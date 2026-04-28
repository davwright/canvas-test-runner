# canvas-test-runner

Run Power Apps Canvas App tests via Playwright. Drop-in alternative to `pac test run` (Microsoft Test Engine) for canvas apps that use **modern controls** (ModernTextInput, ModernCombobox, etc.) which Test Engine's preview can't drive.

## Why this exists

Microsoft's Test Engine (preview) couldn't:
- `Select(modernCombobox)` — "Unable to select control"
- `SetProperty(modernCombobox.Selected, ...)` — TargetInvocationException

Microsoft's contribution rules forbid PRs to the JS layer where the fix would live. After patching the C# layer and confirming the closed binary ecosystem won't accept rebuilt DLLs, this project takes a different angle: **Playwright drives the rendered DOM directly**, which works for both classic and modern controls.

## Status

- [x] Repo + milestones + issues
- [x] [#1 POC: Rundgang flow end-to-end](https://github.com/davwright/canvas-test-runner/issues/1)
- [x] [#3 Suite YAML loader](https://github.com/davwright/canvas-test-runner/issues/3) — `Suite-X.fx.yaml` files run unchanged
- [ ] [#2 Auth: globalSetup with storageState](https://github.com/davwright/canvas-test-runner/issues/2) — partial (basic 8h cache works)
- [ ] [#4 CLI runner](https://github.com/davwright/canvas-test-runner/issues/4)
- [ ] [#5 Coverage: control-type translation table](https://github.com/davwright/canvas-test-runner/issues/5)

## How it works

Canvas Apps render every control as a DOM element with a `data-control-name="<logical-name>"` attribute. That's true for both classic (OpenAjax) and modern (React) controls. Playwright finds them, clicks them, fills inputs, reads text. No Power Fx engine needed for the test runner — just translate the four common steps:

| Test Studio Power Fx | Playwright |
|---|---|
| `Select(btnFoo)` | `app.locator('[data-control-name="btnFoo"]').click()` |
| `SetProperty(txtFoo.Value, "x")` | `app.locator('[data-control-name="txtFoo"] input').fill("x")` |
| `Assert(lbl.Text = "x", ...)` | `expect(app.locator('[data-control-name="lbl"]')).toHaveText("x")` |
| `Trace("msg")` | `console.log("msg")` |

The canvas app lives inside an `iframe[name="fullscreen-app-host"]` — all locators are scoped to that frame.

## Quick start

```bash
npm install
npx playwright install chromium

# First run — interactive login (Chromium opens, you sign in)
npx playwright test --headed

# Subsequent runs — silent and headless
npx playwright test
```

Storage state is cached at `.auth/osis-dev.json` for 8 hours. After that, an interactive re-login is required.

## Configure a different app

Set `APP_URL` to your canvas app's play URL:

```bash
APP_URL='https://apps.powerapps.com/play/e/<env>/an/<appname>?tenantId=<tenant>' npx playwright test
```

## Project layout

- `auth/global-setup.ts` — interactive sign-in, caches `storageState` to `.auth/`
- `src/suite-loader.ts` — parses `Suite-X.fx.yaml` (Test Studio's format) into typed structures
- `src/translator.ts` — Power Fx step → Playwright action (Select / SetProperty / Assert / Trace)
- `suites/Suite-RundgangAdmin.fx.yaml` — example suite, copied from osis
- `tests/suite-runner.spec.ts` — generic spec; reads `SUITE_PATH` (default `suites/Suite-RundgangAdmin.fx.yaml`) and runs all cases sequentially in one browser context (matches Test Studio behaviour)
- `tests/rundgang.spec.ts` — hand-written reference spec (kept as a sanity baseline)
- `playwright.config.ts` — runner config; uses `globalSetup`

### Running a different suite

```bash
SUITE_PATH=suites/Suite-MyOther.fx.yaml npx playwright test tests/suite-runner.spec.ts
```

## License

MIT
