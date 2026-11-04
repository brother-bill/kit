# libBtn Directive

The `libBtn` directive applies self-contained ngx-ui styling to native `<button>` and `<a>` elements via `--ui-*` design tokens. No Angular Material dependency — no `MatButtonModule`, no `mat-button` attribute, no `<mat-icon>`.

## Features

- 🎨 **Variant System**: `primary`, `secondary`, `tertiary`, `warn`, `neutral` colour intents
- 🖼️ **Appearance System**: `text`, `filled`, `outlined`, `elevated`, `tonal`, `icon`, `fab`, `mini-fab`
- ♿ **Automatic Accessibility**: Icon buttons automatically enforce an accessible label at dev time
- ⏳ **Loading State**: Built-in spinner with `[loading]`, automatic `disabled` + `aria-busy` management
- ⚙️ **Global Configuration**: Configure defaults via `provideLibButtonConfig()`
- 🎯 **Type-Safe**: Full TypeScript definitions for variants and appearances

## Quick Start

### 1. Import the Directive

`LibBtnDirective` is a standalone directive. Import it (plus any helpers you need) directly in your component:

```typescript
import { Component } from '@angular/core';
import { LibBtnDirective } from '@singularity/ngx-ui';
import { LibIconComponent } from '@singularity/ngx-ui';
import { LibToolTipDirective } from '@singularity/ngx-ui';

@Component({
  selector: 'app-example',
  standalone: true,
  imports: [LibBtnDirective, LibIconComponent, LibToolTipDirective],
  template: `
    <button libBtn>Primary Button</button>
    <button libBtn="secondary">Cancel</button>
    <button appearance="icon" libBtn libTooltip="Delete">
      <lib-icon name="delete" />
    </button>
  `
})
export class ExampleComponent {}
```

> There is no `MatButtonModule` or any other Material import required.

### 2. (Optional) Global Configuration

Override defaults in `app.config.ts`:

```typescript
import { ApplicationConfig } from '@angular/core';
import { provideLibButtonConfig } from '@singularity/ngx-ui';

export const appConfig: ApplicationConfig = {
  providers: [
    provideLibButtonConfig({
      defaultVariant: 'primary',   // 'primary' | 'secondary' | 'tertiary' | 'warn' | 'neutral'
      a11yMode: 'warn',            // 'strict' | 'warn' | 'off'
      enforceIconButtonTooltips: true,
      loadingDefaults: {
        diameter: 20,
        strokeWidth: 2,
      },
    }),
  ],
};
```

## Usage Examples

### Basic Button Variants

The directive value sets the colour intent. Bare `libBtn` resolves to the configured default (`'primary'`).

```html
<!-- Primary (default) -->
<button libBtn>Save</button>

<!-- Secondary -->
<button libBtn="secondary">Cancel</button>

<!-- Tertiary -->
<button libBtn="tertiary">Learn More</button>

<!-- Warn — for destructive actions -->
<button libBtn="warn">Delete Account</button>

<!-- Neutral -->
<button libBtn="neutral">Dismiss</button>
```

### Button Appearances

The `appearance` attribute controls the visual style. Default is `text`.

```html
<!-- Text (default) -->
<button appearance="text" libBtn>Text Button</button>

<!-- Filled -->
<button appearance="filled" libBtn>Filled Primary</button>
<button appearance="filled" libBtn="secondary">Filled Secondary</button>

<!-- Outlined -->
<button appearance="outlined" libBtn>Outlined Primary</button>
<button appearance="outlined" libBtn="secondary">Outlined Secondary</button>

<!-- Elevated -->
<button appearance="elevated" libBtn>Elevated</button>

<!-- Tonal -->
<button appearance="tonal" libBtn>Tonal</button>
```

### Buttons with Icons

Icons use `<lib-icon name="...">` (not `<mat-icon>`). Place before or after the label text.

```html
<!-- Icon at start -->
<button appearance="text" libBtn>
  <lib-icon name="arrow_back" />
  Back
</button>

<!-- Icon at end -->
<button appearance="text" libBtn>
  Next
  <lib-icon name="arrow_forward" />
</button>

<!-- FAB -->
<button appearance="fab" libBtn>
  <lib-icon name="add" />
</button>

<!-- Mini FAB -->
<button appearance="mini-fab" libBtn>
  <lib-icon name="edit" />
</button>
```

### Icon Buttons

Icon-only buttons use `appearance="icon"`. They **must** have an accessible label — use `libTooltip`, `aria-label`, or `aria-labelledby`. `LibIconBtnDirective` (auto-applied via `hostDirectives`) promotes the tooltip text into `aria-labelledby` automatically.

```html
<!-- ✅ Correct: tooltip provides the accessible name -->
<button appearance="icon" libBtn libTooltip="Delete item">
  <lib-icon name="delete" />
</button>

<!-- ✅ Correct: explicit aria-label -->
<button appearance="icon" libBtn aria-label="Edit item">
  <lib-icon name="edit" />
</button>

<!-- ⚠️ Dev-mode warning: missing accessible label -->
<button appearance="icon" libBtn>
  <lib-icon name="close" />
</button>
```

Tooltips use `libTooltip="..."` (string) or `[libTooltip]="expression"` for dynamic labels — **not** `matTooltip`.

### Loading States

Add `[loading]="..."` directly on the button. When `true`, the directive:
- Injects a `<lib-spinner>` spinner as the first child
- Sets `disabled` on the native element
- Sets `aria-busy="true"` for screen readers

```html
<!-- Regular button with loading -->
<button appearance="filled" libBtn [loading]="isSubmitting">
  Submit
</button>

<!-- Icon button with loading -->
<button appearance="icon" libBtn [loading]="isDeleting" libTooltip="Delete">
  <lib-icon name="delete" />
</button>

<!-- FAB with loading -->
<button appearance="fab" libBtn [loading]="isLoading">
  <lib-icon name="add" />
</button>
```

Optional loading inputs (also set on the `<button>` element):

| Input | Type | Default | Description |
|---|---|---|---|
| `[loading]` | `boolean` | `false` | Show spinner and disable |
| `[loadingDiameter]` | `number` | `20` (from config) | Spinner diameter in px |
| `[loadingLabel]` | `string` | — | Replaces `aria-label` while loading |

### Anchor Links

The directive works on `<a>` elements too:

```html
<a appearance="text" libBtn href="/home">Home</a>
<a appearance="outlined" libBtn="secondary" href="/about">About</a>
```

## API Reference

### `LibBtnDirective` — selector `[libBtn]`

| Input | Type | Default | Description |
|---|---|---|---|
| `libBtn` | `LibButtonVariant \| ''` | `'primary'` | Colour intent: `'primary'` \| `'secondary'` \| `'tertiary'` \| `'warn'` \| `'neutral'` |
| `appearance` | `LibButtonAppearance` | `'text'` | Visual style: `'text'` \| `'filled'` \| `'outlined'` \| `'elevated'` \| `'tonal'` \| `'icon'` \| `'fab'` \| `'mini-fab'` |
| `[loading]` | `boolean` | `false` | Show loading spinner (via `LibBtnLoadingDirective`) |
| `[loadingDiameter]` | `number` | global default | Spinner size override |
| `[loadingLabel]` | `string` | — | `aria-label` while loading |
| `type` | `'button' \| 'submit' \| 'reset' \| null` | `null` | The element's `type`; unset, a `<button>` keeps its native default (`submit` inside a form) |

`exportAs: 'libBtn'`

`LibBtnDirective` extends `LibButtonBaseDirective`, the base it shares with
the game button (`libGameBtn`, which defaults `type` to `"button"` instead),
so the two coexist on one page. Both focus rings read the library's one
focus-ring token set: `--lib-focus-ring-color` (default `--ui-primary`),
`--lib-focus-ring-width` (2px) and, for `libBtn`'s ring drawn outside the box,
`--lib-focus-ring-offset` (2px). See
[design-tokens.md](../../../../../../../guidelines/frontend/theming/design-tokens.md#focus-ring---lib-focus-ringcolorwidthoffset).

Host directives applied automatically (never use directly):
- `LibIconBtnDirective` — accessible-name validation for `appearance="icon"` buttons
- `LibBtnLoadingDirective` — spinner lifecycle, `disabled`, `aria-busy`

### `LibButtonConfig`

| Property | Type | Default | Description |
|---|---|---|---|
| `defaultVariant` | `LibButtonVariant` | `'primary'` | Fallback when bare `libBtn` is used |
| `a11yMode` | `'strict' \| 'warn' \| 'off'` | `'warn'` | How to surface icon-button a11y violations |
| `enforceIconButtonTooltips` | `boolean` | `true` | Whether to warn on icon buttons missing a label |
| `loadingDefaults.diameter` | `number` | `20` | Default spinner diameter |
| `loadingDefaults.strokeWidth` | `number` | `2` | Default spinner stroke width |

## Accessibility

### Icon button rule

When `appearance="icon"` and `enforceIconButtonTooltips` is `true` (the default), `LibIconBtnDirective` checks (in dev mode) that the button has one of:

1. `libTooltip` — promoted from `aria-describedby` to `aria-labelledby` automatically
2. `aria-label`
3. `aria-labelledby`

Violation behaviour depends on `a11yMode`:

| Mode | Effect |
|---|---|
| `strict` | `console.error` + red outline on the button |
| `warn` (default) | `console.warn` only |
| `off` | No validation |

### Loading state

`[loading]="true"` sets `aria-busy="true"` and `disabled` simultaneously, ensuring the button is unreachable by assistive technology while the operation is in progress. Restore is automatic when `loading` returns `false`.

### Best Practices

1. **Always provide a tooltip or `aria-label` on icon buttons.**
   ```html
   <button appearance="icon" libBtn libTooltip="Close dialog">
     <lib-icon name="close" />
   </button>
   ```

2. **Match the variant to the action's importance.**
   - `primary` — main / positive action (Save, Submit, Confirm)
   - `secondary` — alternative / neutral action (Cancel, Back)
   - `tertiary` — low-emphasis action (Learn More, Skip)
   - `warn` — destructive action (Delete, Remove)
   - `neutral` — de-emphasised (Dismiss, Later)

3. **Use semantic HTML.**
   ```html
   <button type="submit" appearance="filled" libBtn>Submit Form</button>
   <a appearance="text" libBtn href="/help">Help</a>
   ```

4. **Use strict mode in development.**
   ```typescript
   provideLibButtonConfig({
     a11yMode: isDevMode() ? 'strict' : 'warn',
   })
   ```

## Configuration — Component Level

Override defaults for a subtree by providing `LIB_BUTTON_CONFIG` in a component's `providers`:

```typescript
import { LIB_BUTTON_CONFIG } from '@singularity/ngx-ui';

@Component({
  providers: [
    {
      provide: LIB_BUTTON_CONFIG,
      useValue: { defaultVariant: 'tertiary', a11yMode: 'off' },
    },
  ],
  template: `...`,
})
export class CustomComponent {}
```

## Troubleshooting

### Icon button warning in dev mode

**Symptom:** `[lib-icon-btn] Icon button lacks accessible text.`

**Fix:** Add `libTooltip`, `aria-label`, or `aria-labelledby`:
```html
<!-- Before -->
<button appearance="icon" libBtn>
  <lib-icon name="delete" />
</button>

<!-- After -->
<button appearance="icon" libBtn libTooltip="Delete">
  <lib-icon name="delete" />
</button>
```

### Styles not applying

**Symptom:** Button renders unstyled.

**Fix:** Ensure ngx-ui styles are imported in your global stylesheet:
```scss
@use '@singularity/ngx-ui/styles';
```

### Loading spinner not appearing

**Symptom:** `[loading]="true"` has no effect.

**Fix:** The `loading` input is forwarded from `LibBtnLoadingDirective` via `hostDirectives`. Confirm you are binding to the element that carries `libBtn`:
```html
<!-- Correct: [loading] on the same element as libBtn -->
<button appearance="filled" libBtn [loading]="isSubmitting">Submit</button>
```

---

## Migrating from `mat-button` (historical reference)

> This section is for porting code written against the old `@angular/material` integration.
> All `mat-*` attributes and imports have been **fully removed**. The table below maps the old
> Material API to the current ngx-ui API.

| Old (Material) | New (ngx-ui) |
|---|---|
| `import { MatButtonModule }` | `import { LibBtnDirective }` |
| `<button mat-button>` | `<button appearance="text" libBtn>` |
| `<button mat-raised-button>` | `<button appearance="elevated" libBtn>` |
| `<button mat-flat-button>` | `<button appearance="filled" libBtn>` |
| `<button mat-stroked-button>` | `<button appearance="outlined" libBtn>` |
| `<button mat-icon-button>` | `<button appearance="icon" libBtn>` |
| `<button mat-fab>` | `<button appearance="fab" libBtn>` |
| `<button mat-mini-fab>` | `<button appearance="mini-fab" libBtn>` |
| `color="primary"` | `libBtn` (or `libBtn="primary"`) |
| `color="accent"` | `libBtn="secondary"` |
| `color="warn"` | `libBtn="warn"` |
| `matTooltip="..."` | `libTooltip="..."` |
| `<mat-icon>name</mat-icon>` | `<lib-icon name="name" />` |
| `import { MatTooltipModule }` | `import { LibToolTipDirective }` |
| `import { MatIconModule }` | `import { LibIconComponent }` |
