# ESLint Plugin - Custom Accessibility Rules

Shared ESLint plugin for enforcing custom patterns across all Angular apps and libs.

## Usage

```javascript
// apps/*/eslint.config.mjs or libs/*/eslint.config.mjs
import ngxUiPlugin from '../../eslint-plugin/index.mjs';

export default [
  ...baseConfig,
  ...a11yConfig,
  {
    files: ['**/*.html'],
    plugins: { 'ngx-ui': ngxUiPlugin },
    rules: {
      'ngx-ui/button-accessibility': 'error',
      'ngx-ui/icon-button-label': 'error',
      'ngx-ui/prefer-lib-btn': 'error',
    }
  }
];
```

## Rules

### `button-accessibility`
Ensures buttons have accessibility attributes (aria-label, matTooltip, type).

### `icon-button-label`
Enforces labels on `libIconBtn` buttons. Prefers `matTooltip` over `aria-label`.

### `prefer-lib-btn`
Enforces `libBtn` directive on all Material buttons for consistent styling.

## Adding New Rules

1. Create `eslint-plugin/rules/my-rule.mjs`
2. Export from `eslint-plugin/index.mjs`
3. Add to app/lib configs

## Why Not Use Built-in Rules?

`@angular-eslint` doesn't support enforcing custom directive usage. This plugin fills that gap.
