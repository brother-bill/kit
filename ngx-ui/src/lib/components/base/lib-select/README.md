# Select Components

Accessible, Material Design-compliant select and tree-select components that integrate seamlessly with `mat-form-field`.

## Features

- ✅ **Full `mat-form-field` integration** - Works with labels, hints, and errors
- ✅ **WCAG 2.1 AA compliant** - Proper ARIA attributes, keyboard navigation, and focus management
- ✅ **Two variants**: Regular select and tree select with hierarchical options
- ✅ **Configurable parent selectability** - Control whether parent nodes in trees are selectable
- ✅ **Reactive/Template-driven forms** - Full `ControlValueAccessor` support
- ✅ **Keyboard accessible** - Arrow keys, Enter, Space, Home, End, Escape
- ✅ **Material Design 3** - Follows Material Design 3 color tokens and patterns

## Components

### `lib-select`

A standard select dropdown component for flat lists of options.

### `lib-tree-select`

A hierarchical tree select component with expandable/collapsible nodes and configurable parent selectability.

## Installation

The components are exported from `@singularity/ngx-ui`:

```typescript
import {
  LibSelectComponent,
  LibTreeSelectComponent,
  SelectOption,
  TreeSelectOption,
  TreeSelectConfig,
} from '@singularity/ngx-ui';
```

## Usage

### Basic Select

```typescript
import { Component, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { LibSelectComponent, SelectOption } from '@singularity/ngx-ui';

@Component({
  selector: 'app-example',
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    LibSelectComponent,
  ],
  template: `
    <mat-form-field>
      <mat-label>Choose a color</mat-label>
      <lib-select
        [formControl]="colorControl"
        [options]="colorOptions()"
        placeholder="Select a color">
      </lib-select>
      <mat-error>This field is required</mat-error>
    </mat-form-field>
  `,
})
export class ExampleComponent {
  colorControl = new FormControl<string | null>(null, Validators.required);

  colorOptions = signal<SelectOption<string>[]>([
    { id: 'red', label: 'Red', value: 'red' },
    { id: 'blue', label: 'Blue', value: 'blue' },
    { id: 'green', label: 'Green', value: 'green' },
    { id: 'yellow', label: 'Yellow', value: 'yellow', disabled: true },
  ]);
}
```

### Tree Select - Parents Not Selectable (Default)

```typescript
import { Component, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { LibTreeSelectComponent, TreeSelectOption } from '@singularity/ngx-ui';

@Component({
  selector: 'app-tree-example',
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    LibTreeSelectComponent,
  ],
  template: `
    <mat-form-field>
      <mat-label>Choose a food</mat-label>
      <lib-tree-select
        [formControl]="foodControl"
        [options]="foodOptions()"
        [treeConfig]="{ allowParentSelection: false }"
        placeholder="Select food">
      </lib-tree-select>
      <mat-hint>Only leaf items can be selected</mat-hint>
    </mat-form-field>
  `,
})
export class TreeExampleComponent {
  foodControl = new FormControl<string | null>(null);

  foodOptions = signal<TreeSelectOption<string>[]>([
    {
      id: 'fruits',
      label: 'Fruits',
      value: 'fruits',
      children: [
        { id: 'apple', label: 'Apple', value: 'apple' },
        { id: 'banana', label: 'Banana', value: 'banana' },
        { id: 'orange', label: 'Orange', value: 'orange' },
      ],
    },
    {
      id: 'vegetables',
      label: 'Vegetables',
      value: 'vegetables',
      children: [
        { id: 'carrot', label: 'Carrot', value: 'carrot' },
        { id: 'lettuce', label: 'Lettuce', value: 'lettuce' },
      ],
    },
  ]);
}
```

### Tree Select - Parents Selectable with Per-Item Override

```typescript
import { Component, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { LibTreeSelectComponent, TreeSelectOption } from '@singularity/ngx-ui';

@Component({
  selector: 'app-advanced-tree',
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    LibTreeSelectComponent,
  ],
  template: `
    <mat-form-field>
      <mat-label>Choose items</mat-label>
      <lib-tree-select
        [formControl]="itemControl"
        [options]="itemOptions()"
        [treeConfig]="{
          allowParentSelection: true,
          autoExpand: true
        }"
        placeholder="Select items">
      </lib-tree-select>
    </mat-form-field>
  `,
})
export class AdvancedTreeComponent {
  itemControl = new FormControl<string | null>(null);

  itemOptions = signal<TreeSelectOption<string>[]>([
    {
      id: 'all-fruits',
      label: 'All Fruits',
      value: 'all-fruits',
      parentSelectable: true, // This parent IS selectable
      children: [
        { id: 'apple', label: 'Apple', value: 'apple' },
        { id: 'banana', label: 'Banana', value: 'banana' },
      ],
    },
    {
      id: 'vegetables',
      label: 'Vegetables (Categories Only)',
      value: 'vegetables',
      parentSelectable: false, // This parent is NOT selectable
      children: [
        {
          id: 'root-veg',
          label: 'Root Vegetables',
          value: 'root-veg',
          parentSelectable: true, // But this sub-parent IS selectable
          children: [
            { id: 'carrot', label: 'Carrot', value: 'carrot' },
            { id: 'potato', label: 'Potato', value: 'potato' },
          ],
        },
        { id: 'lettuce', label: 'Lettuce', value: 'lettuce' },
      ],
    },
  ]);
}
```

## API Reference

### LibSelectComponent

#### Inputs

| Input         | Type              | Default | Description                              |
| ------------- | ----------------- | ------- | ---------------------------------------- |
| `options`     | `SelectOption[]`  | -       | **Required.** Array of options to display |
| `placeholder` | `string`          | `''`    | Placeholder text when no value selected  |
| `config`      | `SelectConfig`    | `{}`    | Configuration options                    |

#### SelectOption Interface

```typescript
interface SelectOption<T = any> {
  id: string;           // Unique identifier for the option
  label: string;        // Display text
  value: T;             // The value to emit when selected
  disabled?: boolean;   // Whether the option is disabled
  ariaLabel?: string;   // Optional custom ARIA label
}
```

#### SelectConfig Interface

```typescript
interface SelectConfig {
  allowClear?: boolean;         // Whether to allow clearing the selection
  closeOnSelect?: boolean;      // Whether to close on selection (default: true)
  overlayWidth?: number | string; // Custom overlay width
  panelClass?: string | string[]; // Panel class for overlay
}
```

### LibTreeSelectComponent

#### Inputs

| Input         | Type                   | Default | Description                              |
| ------------- | ---------------------- | ------- | ---------------------------------------- |
| `options`     | `TreeSelectOption[]`   | -       | **Required.** Array of tree options      |
| `placeholder` | `string`               | `''`    | Placeholder text when no value selected  |
| `treeConfig`  | `TreeSelectConfig`     | `{}`    | Tree-specific configuration              |
| `config`      | `SelectConfig`         | `{}`    | General configuration options            |

#### TreeSelectOption Interface

```typescript
interface TreeSelectOption<T = any> extends SelectOption<T> {
  children?: TreeSelectOption<T>[]; // Child options
  level?: number;                    // Nesting level (auto-calculated)
  expanded?: boolean;                // Whether the node is expanded
  parentSelectable?: boolean;        // Per-item override for selectability
}
```

#### TreeSelectConfig Interface

```typescript
interface TreeSelectConfig {
  allowParentSelection?: boolean; // Global setting: allow parent items to be selectable (default: false)
  autoExpand?: boolean;           // Whether to auto-expand all nodes (default: false)
  showCheckboxes?: boolean;       // Whether to show checkboxes (default: false)
}
```

## Parent Selectability Logic

The tree select component uses a cascading configuration system for determining whether parent nodes are selectable:

1. **Per-item override** (`parentSelectable` on `TreeSelectOption`) - Highest priority
2. **Global config** (`allowParentSelection` in `TreeSelectConfig`) - Fallback
3. **Default behavior** - Parents are NOT selectable if neither is set

### Examples:

```typescript
// Example 1: Global config makes all parents selectable
treeConfig = { allowParentSelection: true };

// Example 2: Global config disables all parents
treeConfig = { allowParentSelection: false };

// Example 3: Mix of selectable and non-selectable parents
options = [
  {
    id: 'parent1',
    label: 'Selectable Parent',
    value: 'parent1',
    parentSelectable: true, // Override: this one IS selectable
    children: [...]
  },
  {
    id: 'parent2',
    label: 'Non-Selectable Parent',
    value: 'parent2',
    parentSelectable: false, // Override: this one is NOT
    children: [...]
  }
];
```

## Keyboard Navigation

### Regular Select

- **Arrow Down/Up**: Navigate options
- **Home/End**: Jump to first/last option
- **Enter/Space**: Select active option or open dropdown
- **Escape**: Close dropdown

### Tree Select

- **Arrow Down/Up**: Navigate options
- **Arrow Right**: Expand node (if collapsed)
- **Arrow Left**: Collapse node (if expanded)
- **Enter/Space**: Select active option or toggle expansion
- **Escape**: Close dropdown

## Accessibility

All select components follow WCAG 2.1 AA guidelines:

- ✅ Proper ARIA attributes (`role="combobox"`, `aria-expanded`, `aria-controls`, etc.)
- ✅ Keyboard navigation support (all interactions keyboard-accessible)
- ✅ Focus management (focus returns to trigger on close)
- ✅ Screen reader announcements (active descendant tracking)
- ✅ Error state integration with `mat-form-field`
- ✅ Required field indicators
- ✅ Disabled state handling

### ARIA Roles Used

**Regular Select:**
- Trigger: `role="combobox"`
- Panel: `role="listbox"`
- Options: `role="option"`

**Tree Select:**
- Trigger: `role="combobox"`
- Panel: `role="tree"`
- Options: `role="treeitem"`

## Form Integration

Both components implement `ControlValueAccessor` and `MatFormFieldControl`, providing:

- ✅ Reactive forms support
- ✅ Template-driven forms support
- ✅ Validation integration
- ✅ Error state handling
- ✅ Disabled state
- ✅ Required field detection

```typescript
// Reactive forms with validation
form = this.fb.group({
  color: ['', Validators.required],
  food: [null, [Validators.required, customValidator]],
});
```

## Styling

The components use Material Design 3 color tokens and can be customized through CSS variables:

```scss
// Override Material Design tokens
:root {
  --mat-sys-primary: #6750a4;
  --mat-sys-on-surface: #1d1b20;
  --mat-sys-outline: #79747e;
  // ... etc
}
```

Custom panel classes can be applied:

```html
<lib-select
  [config]="{ panelClass: 'my-custom-panel' }"
  [options]="options()">
</lib-select>
```

## Best Practices

1. **Always provide unique IDs** for options
2. **Use signals** for reactive option updates
3. **Set appropriate ARIA labels** for better screen reader support
4. **Combine with mat-form-field** for consistent Material Design UX
5. **Use validators** for form validation
6. **Consider parent selectability** carefully in tree selects

## Examples Repository

For more examples, see the [ngx-ui documentation](https://github.com/your-repo/ngx-ui).

## License

MIT
