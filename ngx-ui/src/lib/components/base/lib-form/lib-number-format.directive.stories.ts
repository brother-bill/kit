import { Component } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibNumberFormatDirective } from './lib-number-format.directive';
import { LibFormFieldComponent } from '../lib-form-field/lib-form-field.component';
import { LibInputDirective } from '../lib-form-field/lib-input.directive';
import { LibLabelComponent, LibHintComponent } from '../lib-form-field/lib-form-field-parts';

/**
 * `libNumberFormat` rounds a reactive numeric control to a fixed number of decimals
 * (on blur and on external value changes). Applied to a labelled `<input libInput>`
 * inside a `lib-form-field`. Type a value and blur to see it normalise to 2 decimals.
 */
@Component({
    selector: 'lib-number-format-demo',
    standalone: true,
    imports: [
        ReactiveFormsModule,
        LibNumberFormatDirective,
        LibFormFieldComponent,
        LibInputDirective,
        LibLabelComponent,
        LibHintComponent,
    ],
    template: `
        <lib-form-field style="width: 320px;">
            <lib-label>Amount</lib-label>
            <input libInput type="number" libNumberFormat [decimals]="decimals" [formControl]="control" />
            <lib-hint>Rounded to {{ decimals }} decimals on blur</lib-hint>
        </lib-form-field>
    `,
})
class NumberFormatDemoComponent {
    decimals = 2;
    readonly control = new FormControl(1234.5678);
}

const meta: Meta<NumberFormatDemoComponent> = {
    title: 'Base/Form/Number Format',
    component: NumberFormatDemoComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [NumberFormatDemoComponent] })],
    argTypes: {
        decimals: { control: { type: 'number', min: 0, max: 6 }, description: 'Decimal places' },
    },
    args: { decimals: 2 },
    render: (args) => ({ props: args, template: `<lib-number-format-demo [decimals]="decimals" />` }),
};

export default meta;
type Story = StoryObj<NumberFormatDemoComponent>;

export const Default: Story = {};
export const ZeroDecimals: Story = { args: { decimals: 0 } };
