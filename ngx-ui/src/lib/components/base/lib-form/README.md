# Form Components & Directives

This form system has been ported from the Oblique Design System and adapted for the Singularity ngx-ui library. It provides a comprehensive set of directives and styles for working with Angular Material form fields.

## Features

- **Input Clear**: Add a clear button to form inputs
- **Number Formatting**: Automatic number formatting with configurable decimal places
- **Error Messages**: Automatic error message display with translation support
- **Required Indicator**: Auto-detect required validators and show asterisk (*)
- **Form Field Sizing**: `.lib-form-sm`, `.lib-form-lg` wrapper classes for consistent sizing
- **Comprehensive Styles**: Full Material form field styling with prefixes, suffixes, and error states

## Installation

No external dependencies required! All directives work with Angular's built-in validators and forms.

### Importing Styles

In your application's main styles file, import the ngx-ui theme which includes form field styles:

```scss
@use '@singularity/ngx-ui/styles' as ngx-ui;

@include ngx-ui.ngx-ui-theme();
```

## Usage Examples

### 1. Input Clear Directive

Add a clear button to any form input:

```typescript
import {LibInputClearDirective} from '@singularity/ngx-ui';

@Component({
  imports: [LibInputClearDirective, MatFormFieldModule, MatInputModule],
  // ...
})
```

```html
<mat-form-field>
  <mat-label>Search</mat-label>
  <input matInput [formControl]="searchControl" />
  <button
    type="button"
    [libInputClear]="searchControl"
    (cleared)="onCleared($event)"
  >
    <mat-icon>close</mat-icon>
    <span class="sr-only">Clear</span>
  </button>
</mat-form-field>
```

#### Options:
- `[libInputClear]`: The form control (AbstractControl, NgModel, or HTMLInputElement) - **Required**
- `[focusOnClear]`: Whether to focus input after clearing (default: true)
- `[datePickerRef]`: Optional MatDatepicker reference for datepicker inputs
- `(cleared)`: Event emitted when the clear button is clicked

### 2. Number Format Directive

Automatically format numbers with configurable decimal places:

```typescript
import {LibNumberFormatDirective} from '@singularity/ngx-ui';
```

```html
<mat-form-field>
  <mat-label>Price</mat-label>
  <input
    matInput
    libNumberFormat
    [decimals]="2"
    [persistent]="true"
    [formControl]="priceControl"
    type="number"
  />
</mat-form-field>
```

#### Options:
- `[decimals]`: Number of decimal places (default: 2)
- `[persistent]`: If true, updates the form control value. If false, only updates display (default: true)

### 3. Error Messages with Angular Validators

Automatically display translated validation errors using Angular's built-in validators:

```typescript
import {
  LibErrorMessagesDirective,
  LibMatErrorDirective,
} from '@singularity/ngx-ui';
import {Validators} from '@angular/forms';

@Component({
  // ...
})
export class MyComponent {
  form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    age: [null, [Validators.required, Validators.min(18), Validators.max(120)]],
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(20)]],
  });
}
```

```html
<form [formGroup]="form">
  <mat-form-field [libErrorMessages]>
    <mat-label>Email</mat-label>
    <input matInput formControlName="email" type="email" />
    <mat-error />  <!-- Auto-populated with error message -->
  </mat-form-field>

  <mat-form-field [libErrorMessages]>
    <mat-label>Age</mat-label>
    <input matInput formControlName="age" type="number" />
    <mat-error />
  </mat-form-field>

  <mat-form-field [libErrorMessages]>
    <mat-label>Username</mat-label>
    <input matInput formControlName="username" type="text" />
    <mat-error />
  </mat-form-field>
</form>
```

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

If translations are missing, sensible defaults are used automatically.

### 4. Required Indicator Directive

Automatically detect required validators and add visual indicators:

```typescript
import {LibRequiredDirective} from '@singularity/ngx-ui';
import {Validators} from '@angular/forms';

@Component({
  // ...
})
export class MyComponent {
  form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],  // Has required validator
    phone: ['']  // Optional field
  });
}
```

```html
<form [formGroup]="form">
  <!-- Shows asterisk (*) automatically -->
  <mat-form-field>
    <mat-label>Email</mat-label>
    <input matInput formControlName="email" libRequired />
  </mat-form-field>

  <!-- No asterisk -->
  <mat-form-field>
    <mat-label>Phone (Optional)</mat-label>
    <input matInput formControlName="phone" />
  </mat-form-field>
</form>
```

The directive:
- ✅ Auto-detects `Validators.required` in the FormControl
- ✅ Adds `aria-required="true"` for accessibility
- ✅ Adds the asterisk (*) to the label (matches Material's native behavior)
- ✅ Updates dynamically if validators change
- ✅ Zero configuration needed

### 5. Form Field Sizing

Control form field sizes with wrapper classes:

```html
<!-- Small forms -->
<div class="lib-form-sm">
  <mat-form-field>
    <mat-label>Small Input</mat-label>
    <input matInput type="text" />
  </mat-form-field>
</div>

<!-- Default size (no wrapper needed) -->
<mat-form-field>
  <mat-label>Default Input</mat-label>
  <input matInput type="text" />
</mat-form-field>

<!-- Large forms -->
<div class="lib-form-lg">
  <mat-form-field>
    <mat-label>Large Input</mat-label>
    <input matInput type="text" />
  </mat-form-field>
</div>
```

### 6. Prefixes and Suffixes

Material form fields support prefixes and suffixes with proper styling:

```html
<!-- Icon prefix -->
<mat-form-field>
  <mat-label>Username</mat-label>
  <input matInput type="text" />
  <mat-icon matIconPrefix>person</mat-icon>
</mat-form-field>

<!-- Text suffix -->
<mat-form-field>
  <mat-label>Distance</mat-label>
  <input matInput type="number" />
  <span matTextSuffix>km</span>
</mat-form-field>

<!-- Both prefix and suffix -->
<mat-form-field>
  <mat-label>Price</mat-label>
  <input matInput type="number" />
  <span matTextPrefix>$</span>
  <span matTextSuffix>USD</span>
</mat-form-field>
```

## Complete Example

```typescript
import {Component, inject} from '@angular/core';
import {FormBuilder, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatInputModule} from '@angular/material/input';
import {MatIconModule} from '@angular/material/icon';
import {
  LibInputClearDirective,
  LibNumberFormatDirective,
  LibErrorMessagesDirective,
  LibMatErrorDirective,
  LibRequiredDirective,
} from '@singularity/ngx-ui';

@Component({
  selector: 'app-user-form',
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    LibInputClearDirective,
    LibNumberFormatDirective,
    LibErrorMessagesDirective,
    LibMatErrorDirective,
    LibRequiredDirective,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="onSubmit()">
      <!-- Email with clear button and required indicator -->
      <mat-form-field [libErrorMessages]>
        <mat-label>Email</mat-label>
        <input matInput formControlName="email" type="email" libRequired />
        <button type="button" [libInputClear]="form.controls.email">
          <mat-icon>close</mat-icon>
        </button>
        <mat-error />
      </mat-form-field>

      <!-- Price with number formatting and prefix -->
      <mat-form-field [libErrorMessages]>
        <mat-label>Price</mat-label>
        <input
          matInput
          libNumberFormat
          [decimals]="2"
          formControlName="price"
          type="number"
          libRequired
        />
        <span matTextPrefix>$</span>
        <mat-error />
      </mat-form-field>

      <!-- Username with length validation -->
      <mat-form-field [libErrorMessages]>
        <mat-label>Username</mat-label>
        <input matInput formControlName="username" type="text" libRequired />
        <mat-hint>3-20 characters</mat-hint>
        <mat-error />
      </mat-form-field>

      <!-- Optional phone number -->
      <mat-form-field [libErrorMessages]>
        <mat-label>Phone (Optional)</mat-label>
        <input matInput formControlName="phone" type="tel" />
        <mat-error />
      </mat-form-field>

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

You can create custom validators and they'll work seamlessly with the error message system:

```typescript
// Custom validator
function ageValidator(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  if (!value) return null;

  if (value < 18) {
    return { 'age.tooYoung': { min: 18, actual: value } };
  }
  if (value > 120) {
    return { 'age.tooOld': { max: 120, actual: value } };
  }

  return null;
}

// Use in form
form = this.fb.group({
  age: [null, [Validators.required, ageValidator]]
});
```

Add translations:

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

## SCSS Variables & Mixins

The form system includes comprehensive SCSS variables and mixins:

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
  // Mobile-first responsive design
  @include layout.lib-media-breakpoint-up(md) {
    width: 50%;
  }

  @include layout.lib-media-breakpoint-down(sm) {
    width: 100%;
  }
}
```

### Available Breakpoints

- `xs`: 0px
- `sm`: 600px
- `md`: 905px
- `lg`: 1240px
- `xl`: 1440px

## Accessibility

All form directives follow WCAG 2.1 AA guidelines:

- ✅ Proper ARIA attributes (`aria-required`, `aria-invalid`, etc.)
- ✅ Keyboard navigation support
- ✅ Screen reader announcements for error messages
- ✅ Focus management
- ✅ Visual indicators for required fields
- ✅ Error messages announced on validation

## API Reference

### LibInputClearDirective

| Input/Output | Type | Default | Description |
|--------------|------|---------|-------------|
| `[libInputClear]` | `AbstractControl \| NgModel \| HTMLInputElement` | - | **Required.** The form control to clear |
| `[focusOnClear]` | `boolean` | `true` | Whether to focus the input after clearing |
| `[datePickerRef]` | `MatDatepicker` | - | Optional datepicker reference |
| `(cleared)` | `EventEmitter<MouseEvent>` | - | Emitted when clear button is clicked |

### LibNumberFormatDirective

| Input | Type | Default | Description |
|-------|------|---------|-------------|
| `[decimals]` | `number` | `2` | Number of decimal places |
| `[persistent]` | `boolean` | `true` | If true, updates form control. If false, only display |

### LibErrorMessagesDirective

| Property | Type | Description |
|----------|------|-------------|
| `errors$` | `Observable<ValidationErrors \| null>` | Observable of current validation errors |

### LibRequiredDirective

No inputs needed - automatically detects `Validators.required` on the control.

## Credits

This form system was ported from the [Oblique Design System](https://oblique.bit.admin.ch/) and adapted for use in the Singularity project with modern Angular patterns and best practices.

## License

MIT
