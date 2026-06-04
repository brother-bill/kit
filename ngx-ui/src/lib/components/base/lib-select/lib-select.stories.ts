import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibSelectComponent } from './lib-select.component';
import { LibOptionComponent } from './lib-option.component';
import { LibOptgroupComponent } from './lib-optgroup.component';
import { LibFormFieldComponent } from '../lib-form-field/lib-form-field.component';
import { LibLabelComponent, LibHintComponent } from '../lib-form-field/lib-form-field-parts';

/**
 * `lib-select` is a combobox/listbox dropdown with content-projected `lib-option`s
 * (optionally grouped by `lib-optgroup`). It composes with `lib-form-field` via the
 * `LIB_FORM_FIELD_CONTROL` token, so the projected `<lib-label>` supplies the
 * accessible name. Non-form usage drives selection with `[value]` / `(valueChange)`.
 */
const meta: Meta<LibSelectComponent> = {
    title: 'Base/Select',
    component: LibSelectComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [
                LibOptionComponent,
                LibOptgroupComponent,
                LibFormFieldComponent,
                LibLabelComponent,
                LibHintComponent,
            ],
        }),
    ],
    argTypes: {
        placeholder: { control: 'text', description: 'Shown when nothing is selected' },
        disabledInput: { control: 'boolean', name: 'disabled', description: 'Disabled state' },
        requiredInput: { control: 'boolean', name: 'required', description: 'Required state' },
    },
    args: { placeholder: 'Choose an account', disabledInput: false, requiredInput: false },
    render: (args) => ({
        props: args,
        template: `
            <lib-form-field style="width: 320px;">
                <lib-label>Account</lib-label>
                <lib-select [placeholder]="placeholder" [disabled]="disabledInput" [required]="requiredInput">
                    <lib-option value="checking">Checking</lib-option>
                    <lib-option value="savings">Savings</lib-option>
                    <lib-option value="credit">Credit card</lib-option>
                </lib-select>
                <lib-hint>Pick the source account</lib-hint>
            </lib-form-field>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibSelectComponent>;

export const Default: Story = {};

export const Grouped: Story = {
    render: (args) => ({
        props: args,
        template: `
            <lib-form-field style="width: 320px;">
                <lib-label>Account</lib-label>
                <lib-select [placeholder]="placeholder">
                    <lib-optgroup label="Cash">
                        <lib-option value="checking">Checking</lib-option>
                        <lib-option value="savings">Savings</lib-option>
                    </lib-optgroup>
                    <lib-optgroup label="Debt">
                        <lib-option value="credit">Credit card</lib-option>
                        <lib-option value="loan" [disabled]="true">Auto loan (closed)</lib-option>
                    </lib-optgroup>
                </lib-select>
            </lib-form-field>
        `,
    }),
};

export const Disabled: Story = { args: { disabledInput: true } };
