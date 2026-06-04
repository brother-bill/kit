import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibFormFieldComponent } from './lib-form-field.component';
import { LibInputDirective } from './lib-input.directive';
import {
    LibLabelComponent,
    LibHintComponent,
    LibErrorComponent,
    LibPrefixDirective,
    LibSuffixDirective,
} from './lib-form-field-parts';
import { LibIconComponent } from '../lib-icon/lib-icon.component';

/**
 * `lib-form-field` is the outlined container (floating label, focus ring, hint/error
 * subscript, prefix/suffix slots) that wraps a control implementing
 * `LIB_FORM_FIELD_CONTROL` — here a native `<input libInput>`. The projected
 * `<lib-label>` is wired to the control's id, so the input is always labelled.
 */
const meta: Meta<LibFormFieldComponent> = {
    title: 'Base/Form Field',
    component: LibFormFieldComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [
                LibInputDirective,
                LibLabelComponent,
                LibHintComponent,
                LibErrorComponent,
                LibPrefixDirective,
                LibSuffixDirective,
                LibIconComponent,
            ],
        }),
    ],
    argTypes: {
        reserveSubscript: {
            control: 'boolean',
            description: 'Reserve subscript space even when empty (prevents layout shift)',
        },
    },
    args: { reserveSubscript: true },
    render: (args) => ({
        props: args,
        template: `
            <lib-form-field [reserveSubscript]="reserveSubscript" style="width: 320px;">
                <lib-label>Email</lib-label>
                <input libInput type="email" placeholder="you@example.com" />
                <lib-hint>We never share it</lib-hint>
            </lib-form-field>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibFormFieldComponent>;

export const Default: Story = {};

export const WithPrefixAndSuffix: Story = {
    render: (args) => ({
        props: args,
        template: `
            <lib-form-field [reserveSubscript]="reserveSubscript" style="width: 320px;">
                <lib-label>Amount</lib-label>
                <lib-icon libPrefix name="attach_money" />
                <input libInput type="number" placeholder="0.00" />
                <lib-icon libSuffix name="info" />
                <lib-hint>Pre-tax total</lib-hint>
            </lib-form-field>
        `,
    }),
};

export const Required: Story = {
    render: (args) => ({
        props: args,
        template: `
            <lib-form-field [reserveSubscript]="reserveSubscript" style="width: 320px;">
                <lib-label>Full name</lib-label>
                <input libInput required placeholder="Ada Lovelace" />
                <lib-hint>Shown as the asterisk on the label</lib-hint>
            </lib-form-field>
        `,
    }),
};
