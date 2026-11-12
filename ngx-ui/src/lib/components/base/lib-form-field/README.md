# Form Field

`<lib-form-field>` is a self-contained part of ngx-ui built on Angular Aria and CDK with `--ui-*` design tokens: the field wrapper and its content parts.

## Features

- **Form field chrome**: `<lib-form-field>` with floating label, focus ring, error subscript, prefix/suffix slots
- **Input binding**: `[libInput]` directive wires native inputs and textareas into the field
- **Required indicator**: the visual asterisk is rendered by `<lib-form-field>` from its control's `required` signal

## Installation

No external dependencies beyond the ngx-ui package. It works with Angular's built-in validators and forms.

### Importing Styles

In your application's main styles file, import the ngx-ui theme which includes form field styles:

```scss
@use '@singularity/ngx-ui/styles' as ngx-ui;

@include ngx-ui.ngx-ui-theme();
```

## Core Parts

The form field is composed from these pieces:

| Symbol | Kind | Selector / token | Role |
|---|---|---|---|
| `LibFormFieldComponent` | Component | `lib-form-field` | Outer chrome — label, focus ring, subscript |
| `LibLabelComponent` | Component | `lib-label` | Floating label text |
| `LibHintComponent` | Component | `lib-hint` | Helper text in the subscript row |
| `LibErrorComponent` | Component | `lib-error` | Error message in the subscript row (`role="status"`) |
| `LibPrefixDirective` | Directive | `[libPrefix]` | Content slot before the control |
| `LibSuffixDirective` | Directive | `[libSuffix]` | Content slot after the control |
| `LibInputDirective` | Directive | `input[libInput]`, `textarea[libInput]` | Wires a native input/textarea as the field control |
| `LIB_FORM_FIELD_CONTROL` | Token | — | Injection token for custom control implementations |

## Usage Examples

### 1. Basic Text Input

```typescript
import {LibFormFieldComponent, LibLabelComponent, LibInputDirective, LibErrorComponent, LibHintComponent} from '@singularity/ngx-ui';

@Component({
  imports: [
    ReactiveFormsModule,
    LibFormFieldComponent,
    LibLabelComponent,
    LibInputDirective,
    LibHintComponent,
    LibErrorComponent,
  ],
})
```

```html
<lib-form-field>
  <lib-label>Email</lib-label>
  <input libInput type="email" [formControl]="emailControl" />
  <lib-hint>We never share your email</lib-hint>
  <lib-error>Enter a valid email address</lib-error>
</lib-form-field>
```

`<lib-error>` is only shown when the control is in an error state (invalid + touched/dirty). `<lib-hint>` is shown otherwise.

### 1a. Validation the page does itself

A field checked by the page rather than by an Angular validator (on save, or
an error the server sent back) sets `[invalid]`; the field then shows its
`<lib-error>` in place of the hint exactly as for a form control:

```html
<lib-form-field>
  <lib-label>Slug</lib-label>
  <input libInput id="slug" [value]="slug()" [invalid]="!!slugError()" (input)="slug.set($any($event.target).value)" />
  <lib-hint>Lowercase letters, digits and hyphens.</lib-hint>
  @if (slugError(); as message) {
    <lib-error>{{ message }}</lib-error>
  }
</lib-form-field>
```

### 2. Prefixes and Suffixes

```html
<!-- Icon prefix -->
<lib-form-field>
  <lib-label>Username</lib-label>
  <lib-icon name="person" libPrefix />
  <input libInput type="text" [formControl]="usernameControl" />
</lib-form-field>

<!-- Text suffix -->
<lib-form-field>
  <lib-label>Distance</lib-label>
  <input libInput type="number" [formControl]="distanceControl" />
  <span libSuffix>km</span>
</lib-form-field>

<!-- Both prefix and suffix -->
<lib-form-field>
  <lib-label>Price</lib-label>
  <span libPrefix>$</span>
  <input libInput type="number" [formControl]="priceControl" />
  <span libSuffix>USD</span>
</lib-form-field>
```

## Custom Controls (LibFormFieldControl)

To wire a custom control (e.g. a date-picker CVA) into `<lib-form-field>`, implement the `LibFormFieldControl` interface and provide yourself via the `LIB_FORM_FIELD_CONTROL` token:

```typescript
import {LIB_FORM_FIELD_CONTROL, type LibFormFieldControl} from '@singularity/ngx-ui';

@Component({
  providers: [{provide: LIB_FORM_FIELD_CONTROL, useExisting: MyPickerComponent}],
})
export class MyPickerComponent implements LibFormFieldControl {
  readonly controlId = 'my-picker';
  readonly focused: Signal<boolean>;
  readonly empty: Signal<boolean>;
  readonly disabled: Signal<boolean>;
  readonly required: Signal<boolean>;
  readonly errorState: Signal<boolean>;
  readonly controlType = 'input' as const;
  setDescribedByIds(ids: string[]): void { /* wire aria-describedby */ }
  focus(): void { /* focus the inner element */ }
}
```

The form-field then handles the floating label, focus ring, and subscript entirely through the interface — no internal knowledge of the control type required.

## SCSS Variables & Mixins

### Using Variables

```scss
@use '@singularity/ngx-ui/styles/core/variables' as vars;

.my-component {
  padding: vars.$lib-spacing-default;
  color: vars.$lib-default;
  border-radius: vars.$lib-border-radius-base;
}
```

### Available Variables

- **Spacing**: `$lib-spacing-xs`, `$lib-spacing-sm`, `$lib-spacing-default`, `$lib-spacing-md`, `$lib-spacing-lg`, `$lib-spacing-xl`, `$lib-spacing-xxl`
- **Colors**: `$lib-default`, `$lib-primary`, `$lib-accent`, `$lib-error`, `$lib-success`, `$lib-warning`
- **Typography**: `$lib-font-size-xs`, `$lib-font-size-sm`, `$lib-font-size-base`, `$lib-font-size-lg`, `$lib-font-size-xl`
- **Borders**: `$lib-border-radius-base`, `$lib-border-radius-button`
- **Z-Index**: `$lib-z-index-controls`, `$lib-z-index-overlay`, etc.

### Using Mixins

```scss
@use '@singularity/ngx-ui/styles/core/mixins/layout' as layout;

.my-component {
  @include layout.lib-media-breakpoint-up(md) { width: 50%; }
  @include layout.lib-media-breakpoint-down(sm) { width: 100%; }
}
```

### Available Breakpoints

- `xs`: 0px — `sm`: 600px — `md`: 905px — `lg`: 1240px — `xl`: 1440px

## Accessibility

All components follow WCAG 2.1 AA:

- `aria-required`, `aria-invalid` and `aria-describedby` are wired automatically
- `<lib-error>` carries `role="status"` (a polite live region) for screen-reader announcements: it waits for the user to pause instead of interrupting them as `role="alert"` would
- `aria-describedby` on the input is kept in sync with active `<lib-hint>` and `<lib-error>` ids
- The visual `*` marker for a required control is rendered by `<lib-form-field>` (aria-hidden, so screen readers hear the aria state, not the asterisk)

## API Reference

### LibFormFieldComponent (`lib-form-field`)

| Input | Type | Default | Description |
|---|---|---|---|
| `[reserveSubscript]` | `boolean` | `true` | Hold space for the subscript row even when empty (prevents layout shift) |

### LibHintComponent (`lib-hint`)

| Input | Type | Default | Description |
|---|---|---|---|
| `[id]` | `string` | auto | Stable id used by `aria-describedby` |
| `[align]` | `'start' \| 'end'` | `'start'` | Position the hint at the start or end of the subscript row |

### LibErrorComponent (`lib-error`)

| Input | Type | Default | Description |
|---|---|---|---|
| `[id]` | `string` | auto | Stable id used by `aria-describedby` |

### LibInputDirective (`input[libInput]`, `textarea[libInput]`)

| Input | Type | Default | Description |
|---|---|---|---|
| `[id]` | `string` | auto | Override the auto-generated control id |
| `[disabled]` | `boolean` | `false` | Disabled state for non-form usages |
| `[required]` | `boolean` | `false` | Required state for non-form usages |
| `[invalid]` | `boolean` | `false` | Error state for non-form usages: validation the page does itself (on save, or an error from the server). Shows `<lib-error>`, sets `aria-invalid`; adds to a bound control's own error state |

## Migrating from Angular Material

Historical reference for projects porting from `@angular/material` form fields.

| Angular Material | ngx-ui replacement |
|---|---|
| `mat-form-field` | `lib-form-field` |
| `mat-label` | `lib-label` |
| `mat-error` | `lib-error` |
| `mat-hint` | `lib-hint` |
| `matInput` | `libInput` |
| `matIconPrefix` / `matTextPrefix` | `libPrefix` |
| `matIconSuffix` / `matTextSuffix` | `libSuffix` |
| `MatFormFieldModule` | `LibFormFieldComponent` + parts (standalone imports) |
| `MatInputModule` | `LibInputDirective` |

`@angular/material` is not installed in this project — the imports above are the only supported API.
