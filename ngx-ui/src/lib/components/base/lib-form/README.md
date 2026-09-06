# Form Components & Directives

This form system is a self-contained part of ngx-ui built on Angular Aria and CDK with `--ui-*` design tokens. It provides the `<lib-form-field>` wrapper, its content parts, and a set of directives for common input behaviours.

## Features

- **Form field chrome**: `<lib-form-field>` with floating label, focus ring, error subscript, prefix/suffix slots
- **Input binding**: `[libInput]` directive wires native inputs and textareas into the field
- **Input Clear**: `[libInputClear]` adds a clear button to any input
- **Number Formatting**: `[libNumberFormat]` — automatic decimal formatting on blur
- **Error Messages**: `[libErrorMessages]` + `[libValidationError]` — auto-populate `<lib-error>` with translated validation messages
- **Required Indicator**: `[libRequired]` — auto-detects `Validators.required` and adds `aria-required`; the visual asterisk is rendered by `<lib-form-field>` from its control's `required` signal
- **Form Field Sizing**: `.lib-form-sm` / `.lib-form-lg` wrapper classes

## Installation

No external dependencies beyond the ngx-ui package. All directives work with Angular's built-in validators and forms.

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
| `LibErrorComponent` | Component | `lib-error` | Error message in the subscript row (`role="alert"`) |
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

### 3. Input Clear Directive

Add a clear button to any form input. The directive does **not** add an accessible name to the button — you must provide one.

```typescript
import {LibInputClearDirective} from '@singularity/ngx-ui';
```

```html
<lib-form-field>
  <lib-label>Search</lib-label>
  <input libInput [formControl]="searchControl" />
  <button
    type="button"
    libSuffix
    [libInputClear]="searchControl"
    [attr.aria-label]="'a11y.clear_input' | translate"
    (cleared)="onCleared($event)"
  >
    <lib-icon name="close" />
  </button>
</lib-form-field>
```

Alternatively use a visually-hidden text span:

```html
<button type="button" libSuffix [libInputClear]="searchControl">
  <lib-icon name="close" />
  <span class="sr-only">{{ 'a11y.clear_input' | translate }}</span>
</button>
```

#### Options

| Input/Output | Type | Default | Description |
|---|---|---|---|
| `[libInputClear]` | `AbstractControl \| NgModel \| HTMLInputElement` | — | **Required.** The control to clear |
| `[focusOnClear]` | `boolean` | `true` | Focus the input after clearing (only works for `HTMLInputElement`) |
| `(cleared)` | `EventEmitter<MouseEvent>` | — | Emitted when the clear button is clicked |

### 4. Number Format Directive

Formats a numeric input to a fixed number of decimal places on blur.

```typescript
import {LibNumberFormatDirective} from '@singularity/ngx-ui';
```

```html
<lib-form-field>
  <lib-label>Price</lib-label>
  <span libPrefix>$</span>
  <input
    libInput
    libNumberFormat
    [decimals]="2"
    [persistent]="true"
    type="number"
    [formControl]="priceControl"
  />
</lib-form-field>
```

#### Options

| Input | Type | Default | Description |
|---|---|---|---|
| `[decimals]` | `number` | `2` | Number of decimal places |
| `[persistent]` | `boolean` | `true` | If `true`, updates the form control value on blur. If `false`, updates only the displayed text |

### 5. Automatic Error Messages

`[libErrorMessages]` watches the bound control and exposes an `errors$` observable. `[libValidationError]` listens to that observable and writes translated messages into the host `<lib-error>`.

```typescript
import {
  LibErrorMessagesDirective,
  LibValidationErrorDirective,
} from '@singularity/ngx-ui';

@Component({
  imports: [
    ReactiveFormsModule,
    LibFormFieldComponent,
    LibLabelComponent,
    LibInputDirective,
    LibErrorComponent,
    LibErrorMessagesDirective,
    LibValidationErrorDirective,
  ],
})
export class MyComponent {
  readonly form = inject(FormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    age: [null, [Validators.required, Validators.min(18), Validators.max(120)]],
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(20)]],
  });
}
```

```html
<form [formGroup]="form">
  <lib-form-field libErrorMessages>
    <lib-label>Email</lib-label>
    <input libInput formControlName="email" type="email" />
    <lib-error libValidationError />  <!-- auto-populated with translated message -->
  </lib-form-field>

  <lib-form-field libErrorMessages>
    <lib-label>Age</lib-label>
    <input libInput formControlName="age" type="number" />
    <lib-error libValidationError />
  </lib-form-field>

  <lib-form-field libErrorMessages>
    <lib-label>Username</lib-label>
    <input libInput formControlName="username" type="text" />
    <lib-hint>3–20 characters</lib-hint>
    <lib-error libValidationError />
  </lib-form-field>
</form>
```

`[libErrorMessages]` **must** be used inside an `NgForm` or `FormGroupDirective` parent — it throws if neither is found.

#### Translation Keys

Error messages use the pattern `i18n.validation.{errorKey}`. Add these to your translation files:

```json
{
  "i18n": {
    "validation": {
      "required": "This field is required",
      "email": "Please enter a valid email address",
      "min": "Value must be at least {{min}}",
      "max": "Value must be at most {{max}}",
      "minlength": "Minimum length is {{requiredLength}} characters",
      "maxlength": "Maximum length is {{requiredLength}} characters",
      "pattern": "Invalid format"
    }
  }
}
```

If a translation key is missing, a sensible English default is used.

#### Custom Translation Prefix

Per-field or app-wide fallback prefix for translation keys not found under `i18n.validation.*`:

```html
<!-- per-field prefix -->
<lib-form-field [libErrorMessages] prefix="my_form.errors.">
  ...
</lib-form-field>
```

```typescript
// app-wide prefix (ApplicationConfig)
import {LIB_VALIDATION_ERROR_PREFIX} from '@singularity/ngx-ui';

{ provide: LIB_VALIDATION_ERROR_PREFIX, useValue: 'my_app.errors.' }
```

Translation lookup order:
1. `i18n.validation.<errorKey>`
2. `<prefix><errorKey>` (per-field prefix, then app-wide prefix)
3. Built-in English default

### 6. Required Indicator Directive

Automatically detects `Validators.required` on the bound control and sets `aria-required="true"`. The visual `*` marker is not the directive's doing: `<lib-form-field>` renders it from its control's `LibFormFieldControl.required` signal (`libInput` / `lib-select` derive that from the same validator), so aria state and asterisk agree by construction.

```typescript
import {LibRequiredDirective} from '@singularity/ngx-ui';
```

```html
<form [formGroup]="form">
  <!-- Asterisk shown automatically -->
  <lib-form-field>
    <lib-label>Email</lib-label>
    <input libInput formControlName="email" libRequired />
  </lib-form-field>

  <!-- No asterisk -->
  <lib-form-field>
    <lib-label>Phone (Optional)</lib-label>
    <input libInput formControlName="phone" />
  </lib-form-field>
</form>
```

Valid selector forms:

```html
<input libInput formControlName="x" libRequired />
<input libInput [formControl]="ctrl" libRequired />
<input libInput [(ngModel)]="value" libRequired />
```

The directive watches `statusChanges` and updates `aria-required` dynamically if validators are added or removed at runtime; the form field's asterisk tracks the same changes through the control's `required` signal.

### 7. Form Field Sizing

```html
<!-- Small -->
<div class="lib-form-sm">
  <lib-form-field>
    <lib-label>Small Input</lib-label>
    <input libInput type="text" />
  </lib-form-field>
</div>

<!-- Default (no wrapper needed) -->
<lib-form-field>
  <lib-label>Default Input</lib-label>
  <input libInput type="text" />
</lib-form-field>

<!-- Large -->
<div class="lib-form-lg">
  <lib-form-field>
    <lib-label>Large Input</lib-label>
    <input libInput type="text" />
  </lib-form-field>
</div>
```

## Complete Example

```typescript
import {Component, inject} from '@angular/core';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {
  LibFormFieldComponent,
  LibLabelComponent,
  LibHintComponent,
  LibErrorComponent,
  LibInputDirective,
  LibPrefixDirective,
  LibSuffixDirective,
  LibInputClearDirective,
  LibNumberFormatDirective,
  LibErrorMessagesDirective,
  LibValidationErrorDirective,
  LibRequiredDirective,
} from '@singularity/ngx-ui';

@Component({
  selector: 'app-user-form',
  imports: [
    ReactiveFormsModule,
    LibFormFieldComponent,
    LibLabelComponent,
    LibHintComponent,
    LibErrorComponent,
    LibInputDirective,
    LibPrefixDirective,
    LibSuffixDirective,
    LibInputClearDirective,
    LibNumberFormatDirective,
    LibErrorMessagesDirective,
    LibValidationErrorDirective,
    LibRequiredDirective,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="onSubmit()">

      <!-- Email: required indicator + clear button + auto error -->
      <lib-form-field libErrorMessages>
        <lib-label>Email</lib-label>
        <input libInput formControlName="email" type="email" libRequired />
        <button
          type="button"
          libSuffix
          [libInputClear]="form.controls.email"
          [attr.aria-label]="'Clear email'"
        >
          <lib-icon name="close" />
        </button>
        <lib-error libValidationError />
      </lib-form-field>

      <!-- Price: prefix + number formatting + required -->
      <lib-form-field libErrorMessages>
        <lib-label>Price</lib-label>
        <span libPrefix>$</span>
        <input
          libInput
          libNumberFormat
          [decimals]="2"
          formControlName="price"
          type="number"
          libRequired
        />
        <lib-error libValidationError />
      </lib-form-field>

      <!-- Username: hint + length validation -->
      <lib-form-field libErrorMessages>
        <lib-label>Username</lib-label>
        <input libInput formControlName="username" type="text" libRequired />
        <lib-hint>3–20 characters</lib-hint>
        <lib-error libValidationError />
      </lib-form-field>

      <!-- Optional phone -->
      <lib-form-field libErrorMessages>
        <lib-label>Phone (Optional)</lib-label>
        <input libInput formControlName="phone" type="tel" />
        <lib-error libValidationError />
      </lib-form-field>

      <button type="submit" [disabled]="form.invalid">Submit</button>
    </form>
  `,
})
export class UserFormComponent {
  private readonly fb = inject(FormBuilder);

  readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    price: [0, [Validators.required, Validators.min(0)]],
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(20)]],
    phone: ['', [Validators.pattern(/^\d{10}$/)]],
  });

  onSubmit(): void {
    if (this.form.valid) {
      console.log('Form submitted:', this.form.value);
    }
  }
}
```

## Custom Validators

Custom validators are automatically picked up by the error message system. Provide translations at `i18n.validation.<key>` (or the fallback prefix):

```typescript
function ageValidator(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  if (!value) return null;
  if (value < 18) return { 'age.tooYoung': { min: 18, actual: value } };
  if (value > 120) return { 'age.tooOld': { max: 120, actual: value } };
  return null;
}

readonly form = this.fb.group({
  age: [null, [Validators.required, ageValidator]],
});
```

```json
{
  "i18n": {
    "validation": {
      "age": {
        "tooYoung": "You must be at least {{min}} years old",
        "tooOld": "Maximum age is {{max}} years"
      }
    }
  }
}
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

- Proper `aria-required`, `aria-invalid`, `aria-describedby` wiring managed automatically
- `<lib-error>` carries `role="alert"` and `aria-live="polite"` for screen-reader announcements
- `aria-describedby` on the input is kept in sync with active `<lib-hint>` and `<lib-error>` ids
- `[libInputClear]` button must receive an accessible name from the consumer (see example above)
- `[libRequired]` adds `aria-required="true"`; the visual `*` marker is rendered by `<lib-form-field>` (aria-hidden, so screen readers hear the aria state, not the asterisk)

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

### LibInputClearDirective (`[libInputClear]`)

| Input/Output | Type | Default | Description |
|---|---|---|---|
| `[libInputClear]` | `AbstractControl \| NgModel \| HTMLInputElement` | — | **Required.** The control to clear |
| `[focusOnClear]` | `boolean` | `true` | Focus the input after clearing (HTMLInputElement only) |
| `(cleared)` | `EventEmitter<MouseEvent>` | — | Emitted when the button is clicked |

### LibNumberFormatDirective (`[libNumberFormat]`)

| Input | Type | Default | Description |
|---|---|---|---|
| `[decimals]` | `number` | `2` | Number of decimal places |
| `[persistent]` | `boolean` | `true` | `true`: updates form control on blur; `false`: updates display only |

### LibErrorMessagesDirective (`[libErrorMessages]`)

| Input | Type | Description |
|---|---|---|
| `[prefix]` | `string \| undefined` | Per-field translation-key prefix (fallback after `i18n.validation.*`) |

| Property | Type | Description |
|---|---|---|
| `errors$` | `Observable<ValidationErrors \| null>` | Observable of current validation errors |

### LibValidationErrorDirective (`[libValidationError]`)

No inputs. Place on a `<lib-error>` inside a `[libErrorMessages]` field — reads `errors$` from the parent and renders translated messages into the element.

### LIB_VALIDATION_ERROR_PREFIX (injection token)

App-wide default translation-key prefix. Provide once in `ApplicationConfig`:

```typescript
{provide: LIB_VALIDATION_ERROR_PREFIX, useValue: 'my_app.errors.'}
```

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

## Credits

Directive logic ported from the [Oblique Design System](https://oblique.bit.admin.ch/) and adapted for the Singularity project with modern Angular zoneless patterns and ngx-ui design tokens.

## License

MIT
