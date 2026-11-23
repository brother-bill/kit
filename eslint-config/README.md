# ESLint Plugin - ngx-ui template rules

Shared ESLint plugin that keeps Angular templates on the `libs/ngx-ui`
primitives and gives every icon button an accessible name, and keeps every
Angular package's type sizes relative (`no-fixed-type`).

## Usage

Spread one of the plugin's configs into the app's `eslint.config.mjs`:

```javascript
import ngxUiPlugin from '../../eslint-plugin/index.mjs';

export default createAngularConfig({
    prefix: 'app',
    tsconfigRootDir: import.meta.dirname,
    includeA11y: true,
    a11yConfig,
    additionalRules: [...ngxUiPlugin.configs.recommended],
});
```

| Config | Rules | Used by |
|---|---|---|
| `recommended` | all three, as errors | every Angular app on ngx-ui: tt-budget, client-time, lainas-list, mediabot, tt-marketing |
| `accessibility` | `icon-button-label` only | lepapiyon (no ngx-ui, so a raw button is all it has) and `libs/ngx-ui` (its primitives are the raw elements) |

Both cover `**/*.html` except the host `index.html`, and that includes
inline `template:` strings: `createAngularConfig` runs
`angular.processInlineTemplates` on every non-spec `.ts`, which hands each
inline template to the `**/*.html` rules as a virtual file
(`x.component.ts/0_inline-template-….component.html`), reported against the
`.ts` (audit LIB-40; pinned by `angular-base.test.mjs`). lepapiyon and
tt-marketing, which do not use the shared base, run the processor themselves.
Violations that predate a rule live in the package's `eslint-suppressions.json`
(`eslint . --suppress-all` / `--prune-suppressions`), to be burned down.

The template parser is angular-eslint's bundled compiler, which can lag the
app's: it rejects arrow functions in a template (`update(v => !v)`; write
`set(!v())` or a method) and an escaped quote in a TS template literal
(`'CLI\\'s'`; use a static attribute or the other quote).

Not yet enabled in `apps/pmd-online`, `apps/brobot-admin-ui` or
`apps/brobot-client`: they are submodules, wired in their own repositories.

## Rules

### `prefer-lib-btn`
Flags any `<button>` without an ngx-ui button directive: `libBtn`, or one of
the parts that own a button's look in their own context (`libGameBtn`,
`libPillSelectTrigger`, `libPillTreeTrigger`, `libDateRangeSelectTrigger`,
`libAlertAction`, `libInputClear`, `libListItem`, `libGameMenuItem`).
Behaviour-only directives (`libTooltip`, `libDialogClose`,
`libRovingToolbarItem`) do not count. `allow: ['appFoo']` adds an app's own.

### `icon-button-label`
Flags a `<button>` (or an `<a>` with `libBtn`/`appearance`) whose content has
no text and which has no `aria-label`, `aria-labelledby` or `title`, static or
bound. `<lib-icon>` is aria-hidden unless given `ariaLabel`, so an icon-only
button announces as just "button". `libTooltip` names a button only on
`libBtn appearance="icon"`, where `libIconBtn` turns the tooltip into the
label; elsewhere it is a description.

### `prefer-lib-form-control`
Flags `<select>` (use `<lib-select>`), a text-like `<input>` or a `<textarea>`
without `libInput`/`libDatepicker`/`libAutocomplete` (add `libInput` inside a
`<lib-form-field>`), and `<input type="checkbox">` (use `<lib-checkbox>` or
`<lib-slide-toggle>`). Radio, range, file, color, hidden and button inputs
have no ngx-ui primitive and are left alone. Takes `allow` like
`prefer-lib-btn`.

### `no-fixed-type`
Type is sized in `rem` or a type token, never an absolute unit
([`responsive.md`](../guidelines/frontend/responsive.md#type-scales-with-the-user-not-with-the-viewport),
WCAG 2.2 SC 1.4.4). Reports a bare `px`/`pt`/… size (no `rem`, `em`, `%`,
`var()` beside it) in `font-size`, a `--…font-size` custom property, or the
size of a `font` shorthand, in `.scss`/`.css` files and in a component's
inline `styles`. `max(14px, 0.875rem)` and `var(--x, 12px)` pass. Template
`style` attributes and `[style.font-size.px]` bindings are not read.

**Every Angular package gets it from the shared base**
(`createAngularConfig` in `eslint.angular-base.config.mjs`); nothing to add to
an app's config. Existing violations live in the package's
`fixed-type-allowlist.json`, `{ "<package-relative path>": count }`, a
counted list that **only shrinks**: a file over its count reports every
violation, a file under it reports once until the count is lowered.

- **A package of this repository**: the rule is an error. With no allowlist
  file the allowance is empty.
- **A package that is its own repository** (a submodule: pmd-online,
  brobot-*, apexbio; or a client site): it warns until the package commits
  its allowlist, because it lints against whatever commit of the base its
  superproject has and cannot adopt the rule in the commit that adds it.
  Adopting is one command in that package, then commit the file (`{}` when
  clean):

  ```bash
  node ../../scripts/fixed-type-allowlist.mjs . --write
  ```

After fixing some, run the same command to lower the counts; it refuses to
raise one or add a file.

The CSS reader (`lib/css.mjs`) is pmd-online's from
`pmd/no-component-interaction-styles`, lifted here so every package can lint
its styles.

## Library boundary: `lib/library-boundary.mjs`

Not a plugin rule: a core `no-restricted-imports` block that both shared
configs spread (`eslint.config.mjs` for Node/Nest packages,
`eslint.angular-base.config.mjs` for Angular ones). A workspace library is
imported by package name (`@singularity/ngx-auth`), never by a relative path
into `libs/<name>/src` or `libs/<name>/generated`, nor a deep
`@singularity/<name>/src/…`. If the library does not export what you need,
export it from its public entry (audit LIB-02). Repository tooling importing a
library's build scripts (`libs/contracts/scripts/…`) is allowed.

A package that sets `no-restricted-imports` itself replaces these options;
spread `libraryBoundaryPatterns` into its own `patterns` to keep them.

## Publishable boundary: `no-private-imports`

A package that will be published (`PUBLISHABLE_PACKAGES` in
`lib/publishable-boundary.mjs`: libs/ngx-ui and libs/ngx-utils, which
pmd-online's public GPL-3.0 release compiles in; epic 74) imports nothing
that stays private: `@singularity/contracts`, `@singularity/http-contract`, or
any app, by package name or by a path into `apps/` or those libraries. Every
form is checked, type-only and dynamic included (`import type`, `export … from`,
`import()`, `typeof import('…')`, `require`). `createAngularConfig` turns it on
for the listed packages itself, so no package config can leave it out. A value
such a package needs from the contract is the consuming app's to provide (an
injection token or provider config; ngx-utils' `ANALYTICS_CONTRACT`).

## The baseline: `eslint-suppressions.json`

The raw-element rules landed on apps that already had raw buttons and inputs.
Those are recorded per file in each app's `eslint-suppressions.json` (ESLint
bulk suppressions), so the rules are errors for new code from day one and the
existing ones are counted, not hidden:

- **Adding a raw element** to a file pushes it over its count, and lint fails.
- **Fixing one** leaves a suppression unused, and lint fails with "There are
  suppressions left that do not occur anymore". Run
  `pnpm exec eslint . --prune-suppressions` in the app and commit the smaller
  file. The baseline only shrinks.
- Never regrow it with `--suppress-rule` to get a new raw element past lint.

Only `prefer-lib-btn` and `prefer-lib-form-control` are baselined;
`icon-button-label` had no violations and has none suppressed, and
`no-fixed-type` counts its own in `fixed-type-allowlist.json` (above).

## Tests

`pnpm run test:eslint-plugin`: `eslint-plugin/rules.test.mjs` for the template
rules, `eslint-plugin/rules/no-fixed-type.test.mjs` for `no-fixed-type`, its
wiring in the shared base and the allowlist script, and
`eslint-plugin/lib/library-boundary.test.mjs` for the library boundary and its
wiring in both shared configs, `eslint-plugin/rules/no-private-imports.test.mjs`
and `eslint-plugin/lib/publishable-boundary.test.mjs` for the publishable
boundary (through each package's own config, and its manifest), and
`eslint-plugin/app-configs.test.mjs`,
which pins every in-tree Angular package (not the submodules) to
`createAngularConfig` with its promise, `no-explicit-any` and strict a11y
rules on (audit LIB-41). Pre-push runs them when this folder, either shared
config or the allowlist script changes; `verify.yml` runs the script on every
push to `main` (installed 2026-11-15).

## Adding New Rules

1. Create `eslint-plugin/rules/my-rule.mjs` (template helpers in
   `template-utils.mjs`, the CSS reader in `lib/css.mjs`)
2. Register it in `eslint-plugin/index.mjs` and add it to a config, or to
   `createAngularConfig` for every package (the plugin is vendored with the
   base into client sites: `scripts/new-site/vendor.mjs`, `site-tools`)
3. Add cases to `rules.test.mjs`, or to a `rules/my-rule.test.mjs` beside it
