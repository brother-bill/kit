# ngx-ui: Angular Material → Aria/CDK Migration (✅ COMPLETE — archived log)

> **Status: DONE (2026-06-02). `@angular/material` is fully removed** — 0 source
> imports, 0 `package.json` declarations, not in `node_modules`. `libs/ngx-ui` is
> now a framework-neutral design system built on `@angular/aria` + `@angular/cdk`
> with the `--ui-*` token system, keeping accessible light/dark theming.
>
> **This file is a historical record** of that migration (2026-05-31 → 2026-06-02),
> kept for the design decisions and codemod gotchas it captured. The dated
> sections below are a chronological log: their "Next / Remaining / Phase 4 / TODO"
> notes describe what was still open *at that point in the log* — all of it landed
> by the completion section at the bottom. **Do not read them as open work.**
>
> The `scripts/codemod-*.mjs` files this log cites were deleted on 2026-11-11
> (audit LIB-44), the migration being finished; read one at commit `4eb5276d`
> (`git show 4eb5276d:scripts/codemod-button.mjs`).
>
> For the current theming system and how to use it, see
> [`guidelines/frontend/theming/design-tokens.md`](../../../guidelines/frontend/theming/design-tokens.md).
> The original goal: make `libs/ngx-ui` a framework-neutral, reusable design system
> by removing `@angular/material` entirely and rebuilding on `@angular/aria` +
> `@angular/cdk`, while keeping accessible, well-thought-out light/dark theming.

## Why we're doing this

- Material wasn't a veneer, it was the **foundation**: 73 files import it, 29
  distinct submodules, ~1400 `mat-*` template usages, and **16 of ngx-ui's own
  `lib-*` components wrap Material internally**.
- tt-budget looked "default Material" for one reason: `apps/tt-budget/src/custom-theme.scss`
  just passed `mat.$cyan-palette` to `ui.theme()` with almost no customization.
- Goal: maximum enterprise customizability + a UI system reusable across many
  apps (tt-budget, client-time, calendy, pmd-online…). Aria gives accessible
  *behavior* primitives with zero visual opinion; we own 100% of the look.
- We already use `@angular/aria` (tree/tabs/listbox/grid/menu) and
  `@angular/cdk` (overlay/dialog/a11y/portal) in places, so the primitives are
  proven in this repo.

## Decisions locked

| Topic | Decision |
|---|---|
| End state | Remove `@angular/material` entirely; rebuild on Aria + CDK |
| Theming engine | `@material/material-color-utilities` (HCT algorithm, **zero components**), pinned **0.3.0** |
| Token source of truth | `--ui-*` CSS vars, generated; brand-neutral, reusable |
| Token naming | Renamed `--mat-sys-*` → `--ui-*` (colors only) |
| Migration safety | Keep a `--mat-sys-* → --ui-*` alias layer until Material is gone |
| Material features to keep (revisit LAST) | icon, datepicker, spinner, progress — see caveat below |

### Why material-color-utilities 0.3.0 specifically
- It's the **same HCT color science** `mat.theme()` used internally — so we keep
  the contrast-correct, perceptually-even palette generation without any Material
  components.
- `0.4.0` ships a **broken ESM exports map** → `ERR_MODULE_NOT_FOUND` under
  strict ESM. The unscoped `material-color-utilities` name **404s** on npm.
  `0.3.0` (scoped `@material/...`) imports cleanly. **Do not bump without testing
  a bare `import` under Node ESM first.**

### Caveat on the "keep" list
`datepicker` is NOT cheap to keep — Material's datepicker structurally depends on
`form-field` + `input` + `core` (date adapter + theming). "Keep datepicker" ≈
"keep the heaviest third of Material." `icon`, `spinner`, `progress` are genuinely
cheap (or trivially replaced: spinner/progress ≈ a few lines of CSS/SVG; mat-icon
→ inline SVG sprite). Decide datepicker's fate explicitly in Phase 4.

## How the theming actually works (so you don't relearn it)

**Runtime toggle (DO NOT TOUCH — it's clean):**
`libs/ngx-utils/src/lib/services/theme/theme.service.ts` →
`ThemeService` toggles classes on `<html>`:
- mode: `light` / `dark`
- look: `look-material` / `look-retro`
- also sets `documentElement.style.colorScheme`
- persists to `localStorage` (`user-theme-mode`, `user-theme-look`)

SCSS only has to emit tokens under `html.look-*.light` / `html.look-*.dark`.

**Color architecture during migration (the important part):**
Both `_material.scss` and `_retro.scss`, inside each `.light` / `.dark` selector:
1. `@include mat.theme(...)` — Material emits its full **165** `--mat-sys-*`
   tokens (15 type scales + corner/shape + state-layer opacities + colors). The
   non-color ones are what Material *components* read at runtime.
2. `@include gen.colors-light()` / `colors-dark()` — sets our `--ui-*` colors.
3. `@include gen.mat-sys-aliases()` — re-points `--mat-sys-<color>` at
   `--ui-<color>`.

Because steps 2–3 run **after** `mat.theme()` **in the same selector**, our brand
colors win on specificity while Material's non-color tokens survive. When the last
Material component is gone (Phase 3), drop the `mat.theme()` calls and switch to
`_static-tokens.scss` (`typography()` + `elevation()`) for the leftover non-color
tokens — then `@angular/material` can be uninstalled.

**Contrast (verified, WCAG AA):** seed `#00acc1` →
- onSurface/surface: 16.2:1 light, 14.4:1 dark
- onPrimary/primary: 6.5:1 light, 7.7:1 dark
- onSurfaceVariant/surface: 8.9:1 light, 10.9:1 dark
(AA text needs ≥4.5:1 — comfortably clear.)

## Files added/changed in Phases 1–2 (NOT yet committed)

Added (all in `libs/ngx-ui/`):
- `scripts/generate-theme.mjs` — token generator. Run: `pnpm --filter @singularity/ngx-ui run gen:theme`
- `scripts/rename-tokens.mjs` — one-off `--mat-sys-*`→`--ui-*` color rename (dry-run by default, `--apply` to write)
- `src/lib/styles/themes/theme.config.json` — **the seed config** (seed `#00acc1`, tertiary `#f97316`, contrast 0). Edit + regenerate to rebrand.
- `src/lib/styles/themes/_generated-colors.scss` — GENERATED. 49 light + 49 dark `--ui-*` roles + the `mat-sys-aliases()` mixin. Do not hand-edit.
- `src/lib/styles/themes/_static-tokens.scss` — hand-authored typography + elevation, **staged for Phase 3** (not wired in yet).

Changed:
- `src/lib/styles/themes/_material.scss` — uses generator colors over mat.theme()
- `src/lib/styles/themes/_retro.scss` — same pattern
- `package.json` — added `gen:theme` script + `@material/material-color-utilities@0.3.0` devDep
- ~77 source files across apps + libs — color token refs renamed to `--ui-*`

## Status

- [x] **Phase 1 — Decouple token layer.** Generator built, both looks wired to
      `--ui-*`, `mat.theme()` kept for non-color scaffolding. ngx-ui + tt-budget
      build green. Contrast verified AA.
- [x] **Phase 2 — Rename `--mat-sys-*` → `--ui-*`.** 1325 color-ref replacements
      across 77 files (47 app, 30 lib), 0 malformed, both builds green. Alias
      safety net retained.
- [~] **Phase 3 — Rebuild the 16 `lib-*` components on Aria/CDK**, module by
      module, behind their existing public APIs so tt-budget barely changes.
      - [x] `lib-card` (1/16). Rebuilt Material-free: host is the card surface
        (`--ui-*` tokens, `outlined`/`raised`/`filled` modifier classes +
        `frosted`), and Material's projection slots were replaced with our own
        standalone slot components — `LibCardHeaderComponent`,
        `LibCardTitleComponent`, `LibCardSubtitleComponent`,
        `LibCardContentComponent`, `LibCardActionsComponent`,
        `LibCardFooterComponent` (all exported via `index.ts`'s `export *`).
        Consumer migration was mechanical: `mat-card-*` → `lib-card-*` in
        markup + SCSS. Only `transactions-view` consumes `<lib-card>`, now off
        Material. Spec rewritten (4 tests green); ngx-ui + tt-budget build
        green; full ngx-ui suite 170/170.
      - [x] `lib-progress-bar` (2/16). Rebuilt as a pure-CSS ARIA `progressbar`
        (host carries `role`/`aria-*`; determinate/buffer expose `aria-valuenow`,
        indeterminate/query animate via keyframes with a reduced-motion fallback).
        Full input API preserved (`mode`/`value`/`bufferValue`/`color`/`customClass`/
        aria inputs). Only consumer is `lib-grid-table` (`.loading-bar` only
        positions the host — no Material-internal dependency). Spec rewritten
        (6 tests). ngx-ui + tt-budget build green.
      - [x] `lib-spinner` (NEW primitive). Pure-CSS indeterminate ring sized by
        `diameter`/`strokeWidth`, colored by `currentColor` (inherits button text
        color), `role="progressbar"` + `aria-busy`. Replaces `MatProgressSpinner`.
        **`lib-btn`'s loading directive rewired to it** (`createComponent` +
        `setInput`), so `lib-btn-loading` is now Material-free ahead of the full
        `lib-button` rebuild. Exported via `index.ts`. Spec added (3 tests);
        loading-directive spec updated to assert `lib-spinner`. ngx-ui + tt-budget
        build green; full suite 175/175.
      - [x] `lib-tooltip` (3/16). Rebuilt on CDK Overlay + `AriaDescriber` — no
        `MatTooltip`. Same `libTooltip*` input names preserved (position/disabled/
        show+hide delay/class; `positionAtOrigin` + `touchGestures` accepted as
        no-ops for API compat). Shows on hover/focus, hides on blur/leave/Escape.
        Screen-reader text via persistent `aria-describedby` (not just while
        visible); visual bubble is `aria-hidden`, themed with `--ui-inverse-surface`.
        New `lib-tooltip-content` portal component. Spec added (5 tests, incl. an
        `ApplicationRef.tick()` to flush the overlay's OnPush CD). ngx-ui +
        tt-budget build green.
      - [x] `lib-icon` (NEW primitive — SVG sprite). Decision (2026-05-31): own an
        inline SVG sprite instead of the Material Icons font. `scripts/generate-icon-sprite.mjs`
        reads `icon-names.json` (106 names, the union of every literal + ternary +
        data-driven `icon:` value found across apps/libs, incl. `kindIcon`'s `flag`)
        and bakes classic Material Icons SVGs from the new build-time devDep
        `@material-design-icons/svg` into `icon-sprite.generated.ts` (~22.6 kB).
        `icon-overrides.json` handles non-`filled`/absent names (`info_outline`→
        outlined/info; `account_balance_off`→account_balance). `lib-icon` injects
        the sprite once and renders `<use href="#mi-NAME">`; `currentColor` fill,
        1em sizing, decorative (`aria-hidden`) by default like `mat-icon`, `ariaLabel`
        → `role="img"`. **Re-run `pnpm --filter @singularity/ngx-ui run gen:icons` to add
        icons** (missing names render blank, never fatal). Exported (+ `LibIconName`,
        `LIB_ICON_NAMES`). Spec (5 tests).
      - [x] `lib-menu` (4/16). Behavior was ALREADY Angular Aria (`Menu`/`MenuItem`/
        `MenuTrigger` + CDK focus trap) — its only Material dep was `<mat-icon>`.
        Swapped to `<lib-icon [name]>`, dropped `MatIconModule`. Now fully
        Material-free. Spec updated. ngx-ui 185/185, tt-budget build green.
      - [x] **Bulk `<mat-icon>` → `<lib-icon>` migration — DONE ✅ (whole repo).**
        `scripts/codemod-mat-icon-to-lib-icon.mjs`: 295 template elements rewritten
        across 54 files (content→attr: literal→`name="X"`, `{{e}}`→`[name]="e"`),
        + 50 `MatIconModule`→`LibIconComponent` import swaps (apps use the package
        name; ngx-ui lib files use computed relative paths). **`MatIconModule` now
        has 0 importers** — `@angular/material/icon` is uninstallable in Phase 4.
        - ⚠️ Codemod gotcha (fixed): the regex needed a literal `</mat-icon>`, but
          this repo writes multi-line closing tags as `</mat-icon\n>`; that made
          the non-greedy match overrun. Damage was contained to 2 files
          (duplicate-review, transactions-view), found via leftover-`<mat-icon`/
          `name="…</mat-icon` markers and hand-repaired. All other 52 files were clean.
        - CSS selectors (`mat-icon {`, `.x mat-icon`, `mat-icon[matListItemIcon]`)
          were NOT touched by the codemod; retargeted separately via
          `perl 's/\bmat-icon\b(?!-)/lib-icon/g'` (the `(?!-)` lookahead preserves
          `mat-icon-button`, still a Material button selector until the button phase).
        - a11y `icon-button.rule.ts` updated to detect `mat-icon, lib-icon` and read
          the icon name from `data-icon` (lib-icon) before `textContent` (mat-icon).
        - Verified: ngx-ui **185/185**, tt-budget **41/41**, client-time 2/2, all
          three apps build green. `prediction-stale` icon upgraded from
          `aria-hidden=false`+`[attr.aria-label]` to lib-icon's `[ariaLabel]`.
        - ⏳ Possible blank icons: a data-driven `[name]` value not in the 106-name
          manifest renders nothing (no error). Static names are 100% covered; add any
          stragglers to `icon-names.json` + re-run `gen:icons`.
      - ⏳ **Direct `<mat-spinner>` front (bulk, deferred):** 55 `mat-spinner`
        usages across ~25 tt-budget dialog/panel files still import
        `MatProgressSpinnerModule`. Mechanical swap to `<lib-spinner>` — batch it
        on the direct-mat front (alongside the direct `<mat-card>` conversions)
        before Phase 4. `lib-editable-cell` also still uses `MatProgressSpinner`
        (handled when that component is rebuilt — it's a "hard" one).
      - ⚠️ **Suite has pre-existing flaky a11y specs.** Across repeated full runs
        a *different* 1–3 specs fail each time (icon-button.rule, lib-menu,
        pill-select-trigger, lib-btn) — non-deterministic test isolation, NOT
        caused by this migration. `lib-card` + `lib-progress-bar` specs pass
        deterministically. Worth a separate stabilization pass.
      - ⚠️ **Card module NOT yet uninstallable.** 4 files still use raw
        `<mat-card>` (NOT via lib-card): `billing.component.ts` (35 refs),
        `decrypt-audit.component.ts`, `budget-panel.component.ts`, and a CSS-only
        ref in `import-transactions-dialog`. These are the "direct mat-* front" —
        convert them to `<lib-card>` + slots before `@angular/material/card` can
        be dropped in Phase 4.
- [ ] **Phase 4 — Uninstall `@angular/material`** (drop `mat.theme()`, wire
      `_static-tokens.scss`, remove peerDep), final aesthetic pass, decide
      icon/datepicker/spinner/progress.

## Phase 3 plan (start here next session)

The 16 ngx-ui components that wrap Material, with their Material deps:

| Component | Wraps Material | Suggested order |
|---|---|---|
| `lib-card` | ~~card~~ → **DONE ✅** (Material-free) | 1 (trivial, pure presentational) |
| `lib-button` | button, progress-spinner, tooltip | 2 (high-traffic, good proof) |
| `lib-tooltip` | ~~tooltip~~ → **DONE ✅** (CDK overlay) | 3 (CDK overlay) |
| `lib-menu` | ~~icon~~ → **DONE ✅** (uses lib-icon) | 3 (Aria menu + CDK overlay) |
| `lib-progress-bar` | ~~progress-bar~~ → **DONE ✅** (CSS) | easy (CSS) |
| `lib-alert-banner` | button, icon | easy |
| `lib-pill-select` | icon | mid |
| `lib-sidenav` / `lib-sidenav-nav` | sidenav, list, expansion, divider, icon | mid (CDK layout) |
| `lib-grid-calendar` | checkbox, core, icon | mid |
| `lib-grid-table` | checkbox, icon, menu | mid |
| `lib-pill-tree` | checkbox, form-field, icon, input | hard |
| `lib-date-paginator` / `lib-date-range-select` | datepicker, core, button, icon | hard |
| `lib-editable-cell` | form-field, input, datepicker, button, spinner, tooltip | hard |
| `lib-form` | form-field, input, select, datepicker | **hardest — do last** |

**Chosen order (decided 2026-05-31, after lib-card):** primitives first, then the
high-traffic button. `lib-button` is NOT a wrapper — it layers on Material's
`mat-button` and its loading directive instantiates a real `MatProgressSpinner`,
so it can't go Material-free until we own a spinner + tooltip. ~250 button sites
+ a new variant API ride on it, so it goes LAST of this batch:

1. `lib-progress-bar` (CSS) → 2. a CSS/SVG spinner (replaces `MatProgressSpinner`
in the loading directive) → 3. `lib-tooltip` (CDK overlay) → 4. `lib-menu`
(Aria menu + CDK overlay) → 5. `lib-alert-banner` → **6. `lib-button`** (now
consumes our own spinner + tooltip; variant API replaces `mat-flat/stroked/raised/icon`).

**Approach per component:**
1. Keep the exact public API (`@Input`/`@Output`/selector) so tt-budget templates
   don't change.
2. Replace the Material widget with Aria primitive + CDK (overlay/portal/a11y) +
   our `--ui-*` tokens.
3. Aria has `Select`, `Tabs`, `Listbox`, `Menu`, `Tree`, `Grid` — use them
   instead of mat-select/tabs/etc.
4. Build `ngx-ui` then `tt-budget`; verify keyboard nav + screen-reader (WCAG AA
   is the repo's hard requirement).
5. Once a Material submodule has zero remaining importers, it's effectively
   dropped (final uninstall in Phase 4).

**Strategy note:** because tt-budget mostly consumes `lib-*` (not `mat-*`
directly), rebuilding the `lib-*` internals lets us swap Material out with
minimal app churn. Direct `mat-*` usage in tt-budget feature dialogs is the
other front — inventory those separately when tackling `lib-form`.

## Session 2 progress (2026-06-01) — full Material removal mandate

User: "I need Angular Material fully migrated off" + prefers signals/declarative/
modern Angular (see memory feedback_signals_declarative_modern).

**Modules FULLY eliminated this session (0 importers):** `icon`, `progress-spinner`,
`progress-bar`, `card`, `divider`. `tooltip` down to 1 (just the
`MAT_TOOLTIP_DEFAULT_OPTIONS` config token in lib-ui.providers.ts).

- **Wave 1 (direct-front sweeps, primitives already existed)** via
  `scripts/codemod-wave1-primitives.mjs` (safe token/attr renames — no element
  content capture): `<mat-spinner>`/`<mat-progress-spinner>`→`<lib-spinner>` (55),
  `matTooltip*`→`libTooltip*` (44+3), `<mat-progress-bar>`→`<lib-progress-bar>` (2),
  + import swaps (drops the Material line when the lib symbol is already imported,
  to avoid TS duplicate-identifier). `lib-spinner` numeric inputs now use
  `numberAttribute` so `diameter="20"` coerces. Removed the obsolete
  `MAT_PROGRESS_SPINNER_DEFAULT_OPTIONS` provider + `importProvidersFrom` from
  lib-ui.providers.ts (loading dir reads `loadingDefaults` from LIB_BUTTON_CONFIG).
- **Direct `<mat-card>` front DONE:** billing (35 refs), decrypt-audit, budget-panel
  → `<lib-card>` + slots (token renames + per-file import swaps). `card` module gone.
- **`lib-divider` (NEW primitive):** trivial `role="separator"`, `--ui-outline-variant`,
  `vertical` input (booleanAttribute). Swept all 7 `mat-divider` files. `divider` gone.
- Verified each wave: ngx-ui 187/187, tt-budget + client-time + calendy build green.

**Remaining modules (by importer count):** button 49 · dialog 32 · form-field 28 ·
input 24 · select 20 · checkbox 12 · core 9 · datepicker 8 · chips 6 · snack-bar 4 ·
expansion 4 · slide-toggle 3 · menu 3 (direct) · list 3 · toolbar 2 · sidenav 2 ·
bottom-sheet 2 · autocomplete 2 · tooltip 1 (config) · tabs 1 · table 1 · paginator 1 ·
button-toggle 1 · badge 1.
**Next:** `button` (biggest, self-sufficient signals `libBtn` + `appearance` API),
then the form cluster (form-field+input+select+core+datepicker+autocomplete ≈91, the
hardest), then dialog/bottom-sheet/snack-bar → CDK overlay services, then Phase 4
uninstall.

## Button module — DONE ✅ (2026-06-01)

`libBtn` is now **self-sufficient** (no Material). Modern signals API:
- `libBtn` input = color **variant**: `primary` (default) | `secondary` | `tertiary` |
  `warn` (error/destructive) | `neutral` (Material buttons that had no `color=`).
- `appearance` input = visual style, replacing the `mat-*-button` selectors:
  `text`=mat-button, `filled`=mat-flat-button, `outlined`=mat-stroked-button,
  `elevated`=mat-raised-button, `icon`=mat-icon-button, `fab`/`mini-fab`.
- Full self-contained SCSS on `--ui-*` (`--lb-*` role vars per variant + per-appearance
  rules, state-layer `::before`, focus-visible ring, disabled, icon/fab sizing,
  loading-spinner centering). hostDirectives (LibIconBtn a11y + LibBtnLoading) kept.
- `lib-icon-btn` now detects icon buttons via the host `appearance="icon"` attribute
  (was `inject(MatIconButton)`); a11y `icon-button.rule` selector → `[appearance="icon|fab|mini-fab"]`.
- Removed obsolete `MAT_BUTTON_CONFIG` provider + `forbiddenVariants` config.

`scripts/codemod-button.mjs`: 190 button tags rewritten across the repo (per-tag:
mat-* attr→appearance, static `color=`→variant, ensure `libBtn`; bare Material
buttons → `libBtn="neutral"`). Dynamic `[color]` bindings (confirm-dialog,
account-actions) fixed by hand → `[libBtn]`. **`@angular/material/button` has 0
importers.** ngx-ui 188/188, tt-budget 41/41, all 3 apps build clean (no NG8113).

### Modules FULLY eliminated so far: icon, progress-spinner, progress-bar, card, divider, button
### Remaining: dialog 32 · form-field 28 · input 24 · select 20 · checkbox 12 · core 9 · datepicker 8 · chips 6 · snack-bar 4 · expansion 4 · slide-toggle 3 · menu 3 · list 3 · toolbar 2 · sidenav 2 · bottom-sheet 2 · autocomplete 2 · tooltip 1 (config) · tabs 1 · table 1 · paginator 1 · button-toggle 1 · badge 1
Next big clusters: **form stack** (form-field+input+select+core+datepicker+autocomplete ≈91, hardest) and **overlay services** (dialog 32 + bottom-sheet + snack-bar → CDK Dialog/Overlay). Then the small widgets (checkbox, chips, expansion, slide-toggle, list, toolbar, sidenav, tabs, table, paginator, button-toggle, badge, direct mat-menu).

## Form stack — controls BUILT (2026-06-01), migration pending

The hardest cluster. Built as **composable, signals, OnPush, ViewEncapsulation.None,
WCAG 2.2 AA** primitives (all additive — apps untouched, still green):

- `lib-form-field/` — `LibFormFieldComponent` (outlined box, floating label, focus
  ring, error/hint subscript, prefix/suffix slots). Composition contract:
  `LIB_FORM_FIELD_CONTROL` token (signal-based: focused/empty/disabled/required/
  errorState + setDescribedByIds + focus) — no base class. Controls provide it.
  - `LibInputDirective` (`input[libInput], textarea[libInput]`) implements the
    contract; tracks state via a single `tick` signal bumped on input/blur/
    value+statusChanges, reading live NgControl state (avoids DOM-read-in-computed
    CD races). Reflects aria-invalid/required/describedby.
  - Parts (`lib-form-field-parts.ts`): `lib-label`, `lib-hint`, `lib-error`
    (role=alert), `[libPrefix]`, `[libSuffix]`. Field shows **error XOR hint** and
    wires `aria-describedby` to whichever is visible.
- `lib-select/` — `LibSelectComponent` mat-select replacement: combobox+listbox,
  `aria-activedescendant` keyboard model (arrows/Home/End/Enter/Esc/Tab), CVA +
  `LIB_FORM_FIELD_CONTROL` + `LIB_SELECT_HOST`. Single-select (repo has 0 multiple).
  Content-projected `LibOptionComponent` (`lib-option`, replaces mat-option) which
  derives selected/active from the host token. **Panel is absolutely-positioned
  (NOT CDK overlay)** — mirrors the existing lib-pill-select pattern, so options
  stay in-DOM and the closed-state label resolves without lazy-render hacks.
- Specs: form-field 5, select 5. ngx-ui 198/198.

### Form MIGRATION — NEXT (risky, ~90 `<mat-form-field>` blocks). Plan + gotchas:
- Token renames per block: `mat-form-field`→`lib-form-field`, `mat-label`→`lib-label`,
  `matInput`→`libInput`, `mat-select`→`lib-select`, `mat-option`→`lib-option`,
  `mat-hint`→`lib-hint`, `matPrefix`→`libPrefix`, `matSuffix`→`libSuffix`. Drop
  `appearance="outline"` (only appearance lib supports). Swap module imports
  (MatFormFieldModule/MatInputModule/MatSelectModule) → the lib components.
- ⚠️ **Error machinery:** existing `libErrorMessages` + `<mat-error libMatError />`
  directives are Material-coupled (`contentChild(MatInput/MatSelect)`). Rewire them
  to query `LIB_FORM_FIELD_CONTROL` (or read `LibInputDirective`/`LibSelectComponent`)
  before/with the migration, else error text won't render. Plain `<mat-error>text</mat-error>`
  → `<lib-error>text</lib-error>` is mechanical.
- ⚠️ **Datepicker fields:** `mat-datepicker` (5) sits inside form-fields and needs a
  `lib-datepicker` (not built; drags in `core` date-adapter). Either build lib-datepicker
  first or SKIP datepicker-containing form-fields in the codemod (leave them on Material
  temporarily; MatFormFieldModule stays in those components only).
- ⚠️ **Autocomplete** (2) — `mat-autocomplete` also inside form-fields; needs a lib
  equivalent or stays temporarily.
- `mat-select` value coercion: lib-select compares with `===`; mat-select used the
  same. `[compareWith]` not yet supported — add if any field relied on it.

### Remaining after form controls: dialog 32 · form-field-migration · input/select/core (post-migrate) · datepicker 8 · chips 6 · snack-bar 4 · expansion 4 · slide-toggle 3 · menu 3 · list 3 · toolbar 2 · sidenav 2 · bottom-sheet 2 · autocomplete 2 · tabs 1 · table 1 · paginator 1 · button-toggle 1 · badge 1

## Form MIGRATION — DONE (2026-06-01) for input/select fields

`scripts/codemod-form-field.mjs` migrated **79 `<mat-form-field>` blocks** (per-block
token renames; datepicker/autocomplete blocks SKIPPED → still Material). Then dead
Material form-module imports removed from 16 fully-migrated files.
- Error machinery rewired: `libErrorMessages` now queries `LibInputDirective`/
  `LibSelectComponent` (was MatInput/MatSelect); `libMatError` unchanged.
- `lib-select` gained mat-select-compat non-form API: `[value]` input +
  `selectionChange`/`valueChange` outputs (ai-chat used these), guarded so a bound
  form control still wins. Self-wires `NgControl` (no NG_VALUE_ACCESSOR provider) →
  exposes `ngControl` + real errorState.
- Added `lib-optgroup` (mat-optgroup); `lib-select` queries options with
  `descendants:true` so grouped options are found.
- 🐞 **KEY FIX:** `lib-input`/`lib-select` must subscribe to control value/status
  changes in **ngOnInit, not the constructor** — a `FormControlName`'s control isn't
  bound yet at construction, so `ngControl.statusChanges` is null there and the tick
  never fires (errorState stuck). Subscribe to `ngControl.control.{value,status}Changes`
  in ngOnInit.
- ⚠️ **Codemod gotcha (fixed):** the import-insertion regex broke files whose first
  import is multi-line (wedged the new import inside `import {`), and falsely added
  imports to ngx-ui's own files from JSDoc example markup → circular self-deps. Repaired.
- Verified: ngx-ui 198/198 (1 known-flaky date-range), tt-budget 41/41, all apps green.
- ⏳ **Still on Material (need lib-datepicker / lib-autocomplete first):** ~10
  form-field + 7 input + 7 select importers remain — the datepicker(8)/autocomplete(2)
  fields. Build those controls, then migrate the last fields + drop the modules.

### Remaining modules: dialog 32 · form-field 10 · checkbox 12 · core 9 · datepicker 8 · input 7 · select 7 · chips 6 · snack-bar 4 · expansion 4 · slide-toggle 3 · menu 3 · list 3 · toolbar 2 · sidenav 2 · bottom-sheet 2 · autocomplete 2 · tooltip 1 · tabs 1 · table 1 · paginator 1 · button-toggle 1 · badge 1
Next: **dialog/snack-bar/bottom-sheet → CDK Dialog/Overlay** (self-contained, 38
importers), then **datepicker + autocomplete** (unblocks the last form fields), then
the small widgets (checkbox, chips, expansion, slide-toggle, list, toolbar, sidenav,
tabs, table, paginator, button-toggle, badge, direct mat-menu).

## More eliminations (2026-06-01, session cont.)
- **`toolbar` DONE** — `lib-toolbar` already existed; migrated calendy's `<mat-toolbar>`
  (primary bg via `lib-toolbar .lib-toolbar { background: var(--ui-primary) }`) +
  removed a dead import in transactions-view. 0 importers.
- **`checkbox` DONE** — new `lib-checkbox`: native `<input type=checkbox>` (keyboard/AT)
  + themed box, CVA + self-wired `NgControl` + `[checked]`/`[indeterminate]`/`change`
  for non-form usage (the grid uses `[checked]`). `scripts`-style codemod migrated all
  `<mat-checkbox>`; `lib-grid-table` rewired (`MatCheckboxChange.checked` → boolean arg).
  0 importers. Spec 3 tests.
- **NEW remaining tally (modules with 0 importers so far): icon, progress-spinner,
  progress-bar, card, divider, button, toolbar, checkbox** (+ form-field/input/select
  for non-datepicker fields). ngx-ui green, all 3 apps green.
- ⚠️ Pattern for stateful form controls (reused for checkbox/select): self-wire
  `NgControl` (no NG_VALUE_ACCESSOR provider) + guard the `[value]`/`[checked]` input
  sync `effect` with `if (!this.ngControl)` so a bound form control wins. Subscribe to
  control streams in ngOnInit, not constructor.

## Dialog — DONE via CDK Dialog (2026-06-01)

**CDK (`@angular/cdk/*`) is allowed** — it's the headless toolkit, NOT Material. Dialog
migrated to `@angular/cdk/dialog`:
- `ResponsiveDialogService` rewritten on CDK `Dialog` (was `MatDialog`); same mobile
  full-screen / 95vw sizing. Returns a **`LibDialogRef<T,R>`** wrapper that preserves
  Material's API — `afterClosed()` (→ CDK `closed`), `close()`, `backdropClick()` — and
  Material's `<Component, Result>` generic order, so consumers barely changed. `R = any`
  default (matches Material) so `afterClosed()` results stay loosely typed.
- Provides `LibDialogRef` + `LIB_DIALOG_DATA` into each dialog via CDK config's
  `providers` factory. `LIB_DIALOG_DATA` replaces `MAT_DIALOG_DATA`.
- Layout directives (`lib-dialog.directives.ts`): `[libDialogTitle]`, `<lib-dialog-content>`,
  `<lib-dialog-actions>`, `[libDialogClose]` (closes via injected LibDialogRef). CDK's
  `.cdk-dialog-container` styled globally in `_components.scss` `dialog-theme()` (surface,
  radius, shadow; `.mobile-fullscreen-dialog` → full-screen).
- `scripts/codemod-dialog.mjs` migrated ~29 app files (symbol map + template renames +
  `MatDialog`→`ResponsiveDialogService`); `lib-confirm-dialog` + `lib-ui.providers`
  (dropped `MAT_DIALOG_DEFAULT_OPTIONS`) done by hand. `@angular/material/dialog`: **0 importers.**
- Gotchas (fixed): codemod over-added all 4 dialog directives → cleaned per-file by template
  marker; relative-path depth for lib-confirm-dialog was `../../../` not `../../`; `R=any`.
- Verified: ngx-ui 201/201, tt-budget 41/41, all 3 apps build clean.

Also eliminated: **`toolbar`** (lib-toolbar existed), **`checkbox`** (new lib-checkbox,
native input + CVA + self-wired NgControl + `[checked]`/`[indeterminate]`/`change`).

## snack-bar + bottom-sheet — DONE via CDK (2026-06-01)
- **`LibSnackbarService`** (CDK Overlay, bottom-center) replaces `MatSnackBar`.
  `open(message, action?, config?)` → `LibSnackbarRef` with `dismiss()`/`afterDismissed()`/
  `onAction()`. Themed inverse-surface. Migrated app.component + transactions-view; dropped
  `MAT_SNACK_BAR_DEFAULT_OPTIONS` provider.
  Since LIB-24 (2026-11): one snackbar at a time (`open` dismisses the one showing), the
  `duration` countdown is held while the pointer or focus is on it and restarts in full when
  both leave, and the message is announced through CDK `LiveAnnouncer` (the component is no
  longer a `role="status"` live region, which screen readers skip when attached pre-filled).
- **`LibBottomSheetService`** (CDK Dialog, bottom-anchored full-width) replaces `MatBottomSheet`.
  `LibBottomSheetRef` (`dismiss()`/`afterDismissed()`), `LIB_BOTTOM_SHEET_DATA` token. Container
  styled via `.lib-bottom-sheet-panel` (rounded top, slide-up) in `_components.scss`.
- `@angular/material/{snack-bar,bottom-sheet}`: **0 consumers.** All apps build clean,
  ngx-ui 201/201.

## ELIMINATED (12 modules): icon · progress-spinner · progress-bar · card · divider · button · toolbar · checkbox · dialog · snack-bar · bottom-sheet  (+ form-field/input/select for non-datepicker fields)
## REMAINING: form-field 10 · core 9 · datepicker 8 · select 7 · input 7 · chips 6 · expansion 4 · slide-toggle 3 · menu 3 (direct) · list 3 · sidenav 2 · autocomplete 2 · tooltip 1 · tabs 1 · table 1 · paginator 1 · button-toggle 1 · badge 1
Next: **datepicker (+core date-adapter) + autocomplete** unblock the last form fields; then
widgets (chips, expansion→accordion, slide-toggle→switch, list, sidenav, direct mat-menu, tabs,
table, paginator, button-toggle, badge). All overlay-y ones can lean on CDK Overlay/Dialog.

## Datepicker — lib-calendar BUILT + date-paginator migrated (2026-06-01)

- **`lib-calendar`** (NEW) replaces `mat-calendar`: day / year / multi-year views, full
  keyboard (arrows/Home/End/PageUp-Down/Enter), ARIA `grid`, native `Date` (no
  DateAdapter — `provideNativeDateAdapter` is dropped wherever lib-calendar lands).
  Inputs `startAt`/`selected`/`minDate`/`maxDate`/`startView`; outputs `selectedChange`/
  `monthSelected`/`yearSelected` — same shape as mat-calendar. `date-utils.ts` has the
  native-Date helpers. Spec (4 tests).
- **`lib-date-paginator` migrated** to `lib-calendar` (drop-in: same bindings; the unused
  `viewChild<MatCalendar>` removed, `provideNativeDateAdapter` dropped). Verified green.

### Datepicker — STILL TODO (the two harder consumers):
1. **`lib-date-range-select-panel`** uses Material `DateRange<Date>` + range selection on
   `mat-calendar`. `lib-calendar` is single-date only → **add a range mode** (`rangeStart`/
   `rangeEnd` inputs + in-range highlighting + start/end click logic) before migrating it.
2. **App form-field date inputs** (create-/edit-transaction, edit-recurring-stream dialogs)
   use the `<input matInput [matDatepicker]="picker"><mat-datepicker-toggle><mat-datepicker>`
   pattern → build **`lib-datepicker`** (CDK-overlay popup hosting `lib-calendar`), a
   **`libDatepicker` input directive** (CVA: parse/format Date↔string, NG_VALUE_ACCESSOR;
   coexists with `libInput` for form-field state), and **`lib-datepicker-toggle`** button.
   These form fields were SKIPPED by the form codemod (still mat-form-field) — migrate the
   field + datepicker together. Then drop the last `MatDatepickerModule`/`core` importers.

## ELIMINATED (12 + calendar foundation): … snack-bar · bottom-sheet  +  lib-calendar built, date-paginator migrated
## REMAINING: datepicker (range mode + lib-datepicker, per above) + core 9 (date adapter, goes with datepicker) · form-field 10 / select 7 / input 7 (the datepicker fields) · chips 6 · expansion 4 · slide-toggle 3 · menu 3 (direct) · list 3 · sidenav 2 · autocomplete 2 · tooltip 1 (config) · tabs 1 · table 1 · paginator 1 · button-toggle 1 · badge 1

## Datepicker chain — DONE (2026-06-02): range mode + lib-datepicker + 3 app fields

The full chosen chain (range mode → date-range-select → lib-datepicker → app fields)
is migrated and green. **All app-level + form-field datepicker usage is off Material.**

1. **`lib-calendar` range mode.** Added `rangeStart`/`rangeEnd` inputs + in-range
   highlighting (`in-range`/`is-range-start`/`is-range-end` cell classes; a `::before`
   connecting bar in the gaps using `--ui-primary-container`, endpoints filled
   `--ui-primary`). Single-date mode untouched. Day-cell got `position: relative`.
2. **`lib-date-range-select-panel` migrated** off `mat-calendar`. Dropped
   `MatDatepickerModule` + `DateRange<Date>` + `provideNativeDateAdapter`; replaced the
   `DateRange` signal with a plain `{ start, end }` (`CalendarRange`); template uses
   `<lib-calendar [rangeStart] [rangeEnd] (selectedChange)>`. The panel keeps its own
   `selectingEnd` start/end-click logic. Deleted all the obsolete `::ng-deep .mat-calendar-*`
   SCSS overrides (lib-calendar styles itself) — just `.inline-calendar { width:100% }`.
3. **`lib-datepicker` BUILT** (`libs/.../lib-datepicker/`) — replaces `mat-datepicker`:
   - `LibDatepickerComponent` (`lib-datepicker`, exportAs `libDatepicker`): CDK-Overlay
     popup hosting `lib-calendar` via `TemplatePortal`; flexible-connected below the input
     (fallback above), transparent backdrop, Esc/backdrop close, focuses the active/selected
     cell on open, returns focus to the input on close. `registerInput()` wires the input.
   - `LibDatepickerInputDirective` (`input[libDatepicker]`, exportAs `libDatepickerInput`):
     **provides `NG_VALUE_ACCESSOR`** (overrides the native default accessor) so
     `formControlName` binds a **`Date`**. Formats Date→`MM/DD/YYYY` on writeValue, parses
     typed input (`date-format.ts`: M/D/YYYY + ISO + native fallback), `selectDate()` is the
     calendar-pick path. Registers with the popup via a constructor `effect`. **Coexists with
     `libInput`** — libInput supplies the form-field chrome (focus/empty/error), libDatepicker
     is the value accessor. (libInput provides LIB_FORM_FIELD_CONTROL, NOT NG_VALUE_ACCESSOR,
     so no accessor clash — exactly Material's matInput+MatDatepickerInput split.)
   - `LibDatepickerToggleComponent` (`lib-datepicker-toggle`, `[for]="picker"`): icon button
     (`lib-icon name="event"`) → `picker.open()`. Place with `libSuffix`.
   - Exported from the barrel; spec added (7 tests, incl. format/parse + CVA + toggle-opens).
4. **3 app form-field date fields migrated** (create-transaction, edit-transaction,
   edit-recurring-stream dialogs): `mat-form-field`→`lib-form-field`, `matInput
   [matDatepicker]`→`libInput [libDatepicker]`, `mat-datepicker-toggle matSuffix`→
   `lib-datepicker-toggle libSuffix`, `mat-datepicker`→`lib-datepicker`, `mat-error`→
   `lib-error`; edit-transaction's extra clear-button `matSuffix`→`libSuffix`. Dropped
   `MatFormFieldModule/MatInputModule/MatSelectModule/MatDatepickerModule` + `provideNativeDateAdapter`
   from all three (the date field was their last Material usage). The control value stays a
   `Date` (dialogs do `formValue.date.toISOString()` — unchanged).
   - **transactions-view**: removed its now-**dead** `MatDatepickerModule` import +
     `provideNativeDateAdapter()` provider (its "calendar" is `lib-grid-calendar`, which
     self-provides its adapter — verified all 3 apps still build).
   - **`lib-input-clear.directive`**: dropped the dead `datePickerRef?: MatDatepicker` input +
     `clearDatePicker()` (no consumers; clearing the bound control now propagates to a
     lib-datepicker input via its CVA writeValue). Removes another `@angular/material/datepicker` importer.
   - Verified: ngx-ui **212/212**, tt-budget **41/41** (1 pre-existing flaky routing spec,
     green on rerun), all 3 apps build clean.

### `@angular/material/{datepicker,core}` — NOT yet uninstallable. Exactly 2 importers each remain:
- **`datepicker` → `lib-editable-cell/lib-date-cell.component.ts`** (the only one). Uses Material's
  **datepicker-actions** pattern (`mat-datepicker-actions` + `matDatepickerApply/Cancel` + an Undo
  button) with **tentative selection** — commits only on Apply. `lib-datepicker` currently commits
  on day-click. To migrate: add an **actions/footer projection + pending-value mode** to `lib-datepicker`
  (calendar holds a tentative date; emit on Apply, discard on Cancel), then rebuild lib-date-cell on it.
  This is the "hard" lib-editable-cell work; it's a real feature add, not a token swap.
- **`core` → `lib-grid-calendar.component.ts`** (the only one; self-provides `provideNativeDateAdapter()`).
  A custom multi-select month grid built on `mat-calendar` + checkboxes (transactions-view calendar mode).
  Replacing it means a bespoke multi-select calendar (could reuse `lib-calendar`'s grid with a
  selection-set + checkbox overlay). Medium effort.

**Once both are migrated, `@angular/material/datepicker` + `@angular/material/core` hit 0 importers
and uninstall.** Everything else (range mode, lib-datepicker, all app date fields) is already off Material.

## Build / verify commands

- `npm run gen:theme -w @singularity/ngx-ui` — regenerate color tokens from `theme.config.json`
- `npm run build:ngx-ui` — build the lib (turbo)
- `npm run build:tt-budget` — build the app end-to-end (compiles the theme SCSS)
- Use **turborepo** (`npm run build:<app>`), NOT nx.

## ⚠️ Environment gotchas hit this session (WSL2)

- **File truncation on batched edits.** Running multiple `Edit`/`Write` calls in
  ONE message intermittently truncated files (saw `_retro.scss` cut 502→159 with
  fabricated "keep the rest intact" placeholder comments). **Mitigation: one edit
  per message, `wc -l` after each, `git checkout HEAD -- <file>` to recover.**
- **Heavily lag-buffered tool output.** Reads sometimes returned empty/partial;
  twice I misread buffering as corruption. Re-verify with a fresh command before
  concluding anything's broken.
- A flaky session is fine for mechanical token work; **Phase 3 component logic
  wants a stable session** (this is why we're handing off here).

## ✅ MIGRATION COMPLETE (2026-06-02) — `@angular/material` fully removed

`@angular/material` is uninstalled: **0 source imports, 0 package.json declarations,
not in node_modules.** All three apps build clean; ngx-ui **228/228**, tt-budget **41/41**.

### Final waves (this session, after the datepicker chain)
- **Dead-import sweep (Phase A):** removed Material module imports that the prior
  codemods had already orphaned (chips/list/table/autocomplete in transactions-view,
  slide-toggle in payee-create, expansion in transaction-bottom-sheet, the menu in
  lib-grid-table's HTML, and dead form-field/input/select across
  household/settings/import-transactions/simplefin/tree-select — those were CSS-only
  `mat-form-field` selectors, renamed to `lib-form-field`).
- **New primitives built (all `--ui-*`, OnPush, ViewEncapsulation.None, WCAG):**
  - `lib-chip` (static display; `color`/`highlighted`/`selected`; `.lib-chip-set` row helper)
  - `lib-slide-toggle` (native `role=switch` + CVA + `[checked]`/`change`)
  - `libBadge` directive (overlay count/dot badge; global styles via `badge-theme()`)
  - `lib-button-toggle(-group)` (segmented, CVA, `role=radiogroup/radio`)
  - `lib-paginator` (page-size select + range label + prev/next; `LibPageEvent`)
  - `lib-tabs` + `lib-tab` (Aria tablist/tab/tabpanel, roving arrows, deferred panels)
  - `lib-expansion-panel` + header + `lib-panel-title` (independent, body-when-expanded)
  - `lib-list` + `libListItem`/`libListItemIcon`/`Text`/`Title`/`Line`/`Meta` markers
  - `lib-autocomplete` + option + `[libAutocomplete]` trigger (CDK overlay listbox)
- **lib-menu** gained `separator` + per-item `class`; `lib-grid-table`, manage-connections,
  and budget-panel menus migrated `mat-menu` → `lib-menu` (items-array + dispatcher pattern).
- **lib-sidenav rebuilt Material-free:** flexbox side mode (in-flow → content reflows, so
  the whole `updateContentMargins` machinery is gone) + absolute overlay `over` mode with
  backdrop. Same public API (mode/opened/position/rail/resizable/sections + open/close/toggle).
- **lib-sidenav-nav** rebuilt on `lib-expansion-panel` + `lib-list` (was mat-expansion +
  mat-*-list); CSS retargeted to the lib classes.
- **lib-datepicker gained actions/pending mode** (`withActions` + `applyPending()`/`cancel()`)
  → **lib-date-cell** rebuilt on it (drops the last `@angular/material/datepicker` importer).
- **lib-grid-calendar** dropped `@angular/material/core`: a `NativeDateHelper` +
  `NATIVE_DATE_FORMATS` (native `Date`/`Intl`) drop-in replaces the injected `DateAdapter`/
  `MAT_DATE_FORMATS` — same method names, so its ~70 call sites were untouched.
- **Theming cutover (Phase E):** `_material.scss`/`_retro.scss` drop `@use '@angular/material'`
  and `mat.theme()`; non-color scaffolding now comes from `_static-tokens.scss`
  (`typography()` + `elevation()`), colors from `generated-colors` (+ the `--mat-sys-*`→`--ui-*`
  alias layer, retained for the remaining token refs). App `custom-theme.scss` files drop
  `@use mat` + the palette arg (`ui.theme()`) + all dead `mat.*-overrides()`. `_components.scss`
  dropped its `mat.button/fab/icon-button-overrides`. `lib-ui.providers` dropped the
  `MAT_FORM_FIELD/TOOLTIP/SELECT` default-options block. The 2 specs dropped `MATERIAL_ANIMATIONS`.
- **Uninstalled** `@angular/material` from all 7 package.json (root + 5 apps + ngx-ui peerDep);
  `npm install` pruned it.

### Modules eliminated (all): icon · progress-spinner · progress-bar · card · divider · button · toolbar · checkbox · dialog · snack-bar · bottom-sheet · form-field · input · select · datepicker · core · tooltip · menu · chips · expansion · slide-toggle · list · sidenav · autocomplete · tabs · table · paginator · button-toggle · badge

### Remaining follow-ups (cosmetic, non-blocking)
- A few dead `.mat-mdc-*` CSS selectors linger harmlessly in `_components.scss`
  (form-field-disabled prefix/suffix, dialog-surface) — they match nothing now; delete on sight.
- Phase 4's optional final aesthetic pass (e.g. restoring the search-field pill shape on
  `lib-form-field`, which was a `mat.form-field-overrides` tweak) is open.
- The `--mat-sys-*` alias layer is still emitted; once all `--mat-sys-*` refs are renamed to
  `--ui-*` it can be dropped, but it's harmless to keep.
