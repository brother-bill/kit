# ESLint Plugin - ngx-ui template rules

Shared ESLint plugin that keeps Angular templates on the `libs/ngx-ui`
primitives and gives every icon button an accessible name.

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

Both cover `**/*.html` except the host `index.html`. Apps on the shared
`createAngularConfig` lint only their `.html` templates; inline `template:`
strings are linted only where the app's config runs
`angular.processInlineTemplates` (lepapiyon, tt-marketing).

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
`icon-button-label` had no violations and has none suppressed.

## Tests

`pnpm run test:eslint-plugin` (`node --test eslint-plugin/rules.test.mjs`).

## Adding New Rules

1. Create `eslint-plugin/rules/my-rule.mjs` (helpers in `template-utils.mjs`)
2. Register it in `eslint-plugin/index.mjs` and add it to a config
3. Add cases to `rules.test.mjs`
