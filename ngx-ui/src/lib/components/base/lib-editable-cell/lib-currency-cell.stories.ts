import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibCurrencyCellComponent } from './lib-currency-cell.component';

/**
 * Inline-editable currency cell. Displays a formatted amount (color-coded for
 * sign) and becomes a labelled number input on activation.
 */
const meta: Meta<LibCurrencyCellComponent> = {
    title: 'Base/Editable Cell/Currency Cell',
    component: LibCurrencyCellComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibCurrencyCellComponent] })],
    argTypes: {
        value: { control: 'number' },
        currencyCode: { control: 'text' },
        disabled: { control: 'boolean' },
        hasOverrideInput: { control: 'boolean', name: 'hasOverride' },
    },
    args: {
        value: -42.5,
        currencyCode: 'USD',
        disabled: false,
        hasOverrideInput: false,
    },
    render: (args) => ({
        props: args,
        template: `
            <div style="position: relative; width: 200px; height: 44px; border: 1px solid var(--ui-outline, #ccc); border-radius: 4px;">
                <lib-currency-cell
                    [value]="value"
                    [currencyCode]="currencyCode"
                    [disabled]="disabled"
                    [hasOverride]="hasOverrideInput" />
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibCurrencyCellComponent>;

export const Outflow: Story = {};
export const Inflow: Story = { args: { value: 1200 } };
export const WithOverride: Story = { args: { hasOverrideInput: true } };
