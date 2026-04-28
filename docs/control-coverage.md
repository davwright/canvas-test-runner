# Control coverage

How each Canvas App control type maps to Playwright actions in `canvas-test-runner`.

The runner finds controls by `data-control-name` — Power Apps emits this attribute for **every** control, classic and modern. That's the mechanical foundation; the table below is just where extra hops are needed (e.g. modern controls render an inner `<input>`).

## Status legend

- ✅ Verified working against a live app
- 🟡 Implemented but unverified
- ❌ Not yet supported (planned)

## Controls

| Control type | Power Fx step | Translator behaviour | Status |
|---|---|---|---|
| `Button@` (classic) | `Select(btnFoo)` | Click `[data-control-name="btnFoo"]` | ✅ |
| `Button@0.0.45` (modern) | `Select(btnFoo)` | Same — modern button responds to wrapper click | ✅ |
| `Label@` / `Text@` | `Assert(lbl.Text = "x", ...)` | `expect([data-control-name="lbl"]).toContainText("x")` | ✅ |
| `Header@` | `Assert(hdr.Title = "x", ...)` | `toContainText` (Title often has dynamic suffix) | ✅ |
| `TextInput@0.0.54` (modern) | `SetProperty(txt.Value, "x")` | Click + fill on inner `<input>` | ✅ |
| `ModernTextInput@1.0.0` | `SetProperty(txt.Value, "x")` | Same | ✅ |
| `ModernCombobox@1.0.0` | `SetProperty(cmb.SearchText, "x")` | Click + fill on inner `<input>` | ✅ |
| `ModernCombobox@1.0.0` (pick) | `SetProperty(cmb.Selected, "x")` | Click + fill input + click the matching `role=option` | ✅ |
| `Spinner@` | `Assert(sp.Visible = "false", ...)` | (Need `.toBeVisible()` mapping) | 🟡 |
| `Classic/Icon@` | `Select(icnFoo)` | Click `[data-control-name="icnFoo"]` | 🟡 |
| `Icon@0.0.7` (modern, read-only) | n/a (no OnSelect on modern Icon) | — | n/a |
| `Gallery@` (row click) | `Select(galFoo!Item1)` | Click Nth `[role="listitem"]` inside `[data-control-name="galFoo"]` | 🟡 |
| `Gallery@` (child of row) | `Select(galFoo!Item1.icnNext)` | Click `[data-control-name="icnNext"]` inside Nth row | 🟡 |
| `GroupContainer@` / `Container@` | n/a (layout) | — | n/a |
| `Toggle@` (modern) | `SetProperty(tog.Value, "true")` | (Need switch role mapping) | ❌ |
| `DatePicker@` (modern) | `SetProperty(dp.Value, "2026-04-28")` | (Need date input handling) | ❌ |
| Component custom property | `cmpName.MyAction(...)` | n/a — Test Engine couldn't either; expose state through visible labels | n/a |

## Gallery row syntax

We can't write `Index(gal, 1)` — that's runtime Power Fx, not test-time. Use a **path syntax** that mirrors Studio's "Item1" navigation:

```
Select(galSites!Item1)              # click row 1's default action
Select(galSites!Item1.icnNext)      # click icnNext inside row 1
```

Item indexes are 1-based to match Test Studio's convention.

## Extension points

To add a new control type:

1. If it has a Power Fx selector behaviour (i.e. driving an input), add a property branch in `setProperty()` in `src/translator.ts`.
2. If it has a custom DOM (e.g. role=switch for Toggle), add a branch in `selectControl()` or `setProperty()`.
3. Add a row to the table above with verification status.

The mechanical part — `data-control-name` lookup — works for any control without special-casing.
