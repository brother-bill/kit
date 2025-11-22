# libBtn Directive

The `libBtn` directive provides a consistent, accessible button system for Angular applications, extending Angular Material buttons with variant styling and automatic accessibility enhancements.

## Features

- 🎨 **Variant System**: Primary, secondary, and tertiary button variants
- ♿ **Automatic Accessibility**: Icon buttons automatically enforce accessible labels
- ⚙️ **Global Configuration**: Configure defaults globally via dependency injection
- 🔧 **Material Integration**: Seamlessly extends Angular Material buttons
- 🎯 **Type-Safe**: Full TypeScript support with type definitions
- 📋 **ESLint Support**: Custom ESLint rules for enforcing best practices

## Quick Start

### 1. Installation

```bash
npm install @your-org/ngx-ui
```

### 2. Configuration

Configure ngx-ui in your `app.config.ts`:

```typescript
import { ApplicationConfig } from '@angular/core';
import { provideLibUi } from '@your-org/ngx-ui';

export const appConfig: ApplicationConfig = {
  providers: [
    provideLibUi({
      button: {
        defaultVariant: 'primary',
        a11yMode: 'warn',
        enforceIconButtonTooltips: true
      },
      a11y: {
        enabled: true,
        showVisualIndicators: true
      }
    })
  ]
};
```

### 3. Import Directives

```typescript
import { Component } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { LibBtnDirective } from '@your-org/ngx-ui';

@Component({
  selector: 'app-example',
  standalone: true,
  imports: [
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    LibBtnDirective
  ],
  template: `
    <button mat-button libBtn>Primary Button</button>
    <button mat-button libBtn="secondary">Secondary Button</button>
    <button mat-icon-button libBtn matTooltip="Delete">
      <mat-icon>delete</mat-icon>
    </button>
  `
})
export class ExampleComponent {}
```

## Usage Examples

### Basic Button Variants

```html
<!-- Primary variant (default) -->
<button mat-button libBtn>Save</button>

<!-- Secondary variant -->
<button mat-button libBtn="secondary">Cancel</button>

<!-- Tertiary variant -->
<button mat-button libBtn="tertiary">Learn More</button>
```

### Button Appearances

Combine with Material button appearances:

```html
<!-- Filled buttons (default) -->
<button mat-button libBtn>Filled Primary</button>

<!-- Outlined buttons -->
<button mat-button="outlined" libBtn>Outlined Primary</button>
<button mat-button="outlined" libBtn="secondary">Outlined Secondary</button>

<!-- Elevated buttons -->
<button mat-button="elevated" libBtn>Elevated Primary</button>

<!-- Tonal buttons -->
<button mat-button="tonal" libBtn>Tonal Primary</button>
```

### Icon Buttons

Icon buttons automatically enforce accessibility:

```html
<!-- ✅ Good: Has tooltip -->
<button mat-icon-button libBtn matTooltip="Delete item">
  <mat-icon>delete</mat-icon>
</button>

<!-- ✅ Good: Has aria-label -->
<button mat-icon-button libBtn aria-label="Edit item">
  <mat-icon>edit</mat-icon>
</button>

<!-- ⚠️ Warning: Missing accessible label (dev mode warning) -->
<button mat-icon-button libBtn>
  <mat-icon>close</mat-icon>
</button>
```

### Loading States

Using the existing `lib-button` component for loading:

```typescript
@Component({
  template: `
    <lib-button
      [loading]="isLoading"
      [disabled]="isLoading"
      (clicked)="handleClick()">
      Submit
    </lib-button>
  `
})
export class MyComponent {
  isLoading = false;

  async handleClick() {
    this.isLoading = true;
    await this.submitForm();
    this.isLoading = false;
  }
}
```

### Anchor Links

The directive works with anchor elements too:

```html
<a mat-button libBtn href="/home">Home</a>
<a mat-button libBtn="secondary" href="/about">About</a>
```

## Configuration

### Global Configuration

Configure button behavior globally:

```typescript
// app.config.ts
import { provideLibUi } from '@your-org/ngx-ui';

export const appConfig: ApplicationConfig = {
  providers: [
    provideLibUi({
      button: {
        // Default variant for all buttons
        defaultVariant: 'secondary',

        // Accessibility mode: 'strict' | 'warn' | 'off'
        a11yMode: 'strict',

        // Enforce tooltips on icon buttons
        enforceIconButtonTooltips: true,

        // Loading state defaults
        loadingDefaults: {
          diameter: 20,
          labelPrefix: 'Loading',
          strokeWidth: 2
        },

        // Forbidden Material variants (validation)
        forbiddenVariants: [
          'mat-raised-button',
          'mat-fab',
          'mat-mini-fab'
        ]
      }
    })
  ]
};
```

### Component-Level Configuration

You can also configure per-component:

```typescript
import { Component } from '@angular/core';
import { provideLibButton } from '@your-org/ngx-ui';

@Component({
  selector: 'app-custom',
  providers: [
    provideLibButton({
      defaultVariant: 'tertiary',
      a11yMode: 'off'
    })
  ],
  template: `...`
})
export class CustomComponent {}
```

## Accessibility Modes

### `strict` Mode

Logs errors and applies visual indicators:

```typescript
a11yMode: 'strict'
```

- Icon buttons without labels: ❌ Console error + red outline
- Forbidden variants: ❌ Console error

### `warn` Mode (Default)

Logs warnings only:

```typescript
a11yMode: 'warn'
```

- Icon buttons without labels: ⚠️ Console warning
- Forbidden variants: ⚠️ Console warning

### `off` Mode

Disables all validation:

```typescript
a11yMode: 'off'
```

- No validation or warnings

## ESLint Integration

Add ESLint rules for compile-time checking:

```javascript
// eslint.config.mjs
import ngxUiPlugin from '@your-org/ngx-ui/eslint-plugin';

export default [
  {
    files: ['**/*.html'],
    plugins: {
      'ngx-ui': ngxUiPlugin
    },
    rules: {
      'ngx-ui/button-accessibility': 'error',
      'ngx-ui/icon-button-label': 'error',
      'ngx-ui/prefer-lib-btn': 'warn'
    }
  }
];
```

## Architecture

The button system uses Angular's `hostDirectives` feature for composition:

```
libBtn (styling + variants)
  └── libIconBtn (accessibility)
        └── Automatic tooltip/aria-label validation
```

This follows Oblique's pattern of separating concerns:
- `libBtn`: Handles visual styling and variant management
- `libIconBtn`: Handles icon button accessibility requirements

## Migration Guide

### From Plain Material Buttons

```diff
- <button mat-button>Click me</button>
+ <button mat-button libBtn>Click me</button>

- <button mat-button color="accent">Secondary</button>
+ <button mat-button libBtn="secondary">Secondary</button>
```

### From lib-button Component

The new directives complement the existing `lib-button` component:

```html
<!-- Use directive for simple buttons -->
<button mat-button libBtn>Simple</button>

<!-- Use component for loading states -->
<lib-button [loading]="isLoading">Submit</lib-button>
```

## Best Practices

1. **Always use tooltips on icon buttons**
   ```html
   <button mat-icon-button libBtn matTooltip="Clear">
     <mat-icon>clear</mat-icon>
   </button>
   ```

2. **Choose appropriate variants**
   - Primary: Main actions (Submit, Save)
   - Secondary: Alternative actions (Cancel, Back)
   - Tertiary: Less important actions (Learn More, Skip)

3. **Use semantic HTML**
   ```html
   <button type="submit" mat-button libBtn>Submit Form</button>
   <a mat-button libBtn href="/help">Help</a>
   ```

4. **Enable strict mode in development**
   ```typescript
   a11yMode: isDevMode() ? 'strict' : 'warn'
   ```

## API Reference

### LibBtnDirective

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `libBtn` | `'primary' \| 'secondary' \| 'tertiary'` | `'primary'` | Button variant |

### LibIconBtnDirective

This directive is automatically included via `hostDirectives` and requires no additional configuration.

### Configuration Types

See [lib-button.config.ts](../../config/lib-button.config.ts) for complete type definitions.

## Troubleshooting

### Icon buttons showing warnings

**Problem:** Getting warnings about missing accessible labels.

**Solution:** Add `matTooltip` or `aria-label`:
```html
<button mat-icon-button libBtn matTooltip="Delete">
  <mat-icon>delete</mat-icon>
</button>
```

### Styles not applying

**Problem:** Button variant styles not showing.

**Solution:** Import the styles in your global stylesheet:
```scss
@import '@your-org/ngx-ui/styles';
```

### Forbidden variant errors

**Problem:** Getting errors about forbidden Material variants.

**Solution:** Use `mat-button` or `mat-icon-button` instead of deprecated variants:
```diff
- <button mat-raised-button libBtn>Click</button>
+ <button mat-button libBtn>Click</button>
```

## Contributing

See [CONTRIBUTING.md](../../../CONTRIBUTING.md) for development guidelines.

## License

MIT
