import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import {
    LibButtonToggleComponent,
    LibButtonToggleGroupComponent,
} from './lib-button-toggle.component';

/**
 * `lib-button-toggle-group` is a single-select segmented control. It renders
 * as a `role="radiogroup"` with
 * `role="radio"` children, and supports a non-form `[value]` input. The group
 * needs an `aria-label` so the radiogroup has an accessible name.
 */
const meta: Meta<LibButtonToggleGroupComponent> = {
    title: 'Base/Button Toggle',
    component: LibButtonToggleGroupComponent,
    decorators: [
        moduleMetadata({
            imports: [LibButtonToggleGroupComponent, LibButtonToggleComponent],
        }),
    ],
    tags: ['autodocs'],
    argTypes: {
        valueInput: { control: 'text', description: 'Selected value (non-form usage)' },
        ariaLabel: { control: 'text', description: 'Accessible name for the radiogroup' },
    },
    args: { valueInput: 'add', ariaLabel: 'Transaction direction' },
    render: (args) => ({
        props: args,
        template: `
            <lib-button-toggle-group [value]="valueInput" [attr.aria-label]="ariaLabel">
                <lib-button-toggle value="add">Add</lib-button-toggle>
                <lib-button-toggle value="withdraw">Withdraw</lib-button-toggle>
                <lib-button-toggle value="transfer">Transfer</lib-button-toggle>
            </lib-button-toggle-group>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibButtonToggleGroupComponent>;

export const Default: Story = {};
export const WithdrawSelected: Story = { args: { valueInput: 'withdraw' } };
export const WithDisabledOption: Story = {
    render: (args) => ({
        props: args,
        template: `
            <lib-button-toggle-group [value]="valueInput" [attr.aria-label]="ariaLabel">
                <lib-button-toggle value="add">Add</lib-button-toggle>
                <lib-button-toggle value="withdraw">Withdraw</lib-button-toggle>
                <lib-button-toggle value="transfer" disabled>Transfer</lib-button-toggle>
            </lib-button-toggle-group>
        `,
    }),
};

/**
 * `--lib-button-toggle-radius` reshapes the group's outline; unset it keeps
 * 8px. Asserted in a real browser because jsdom does not resolve `var()`;
 * the themed host is not a look, so no VRT baseline.
 */
export const ShapeTokens: Story = {
    parameters: { playGate: true, vrt: { disable: true } },
    render: () => ({
        template: `
            <div style="display:grid;gap:16px;justify-items:start">
                <lib-button-toggle-group value="add" aria-label="Default" class="default-group">
                    <lib-button-toggle value="add">Add</lib-button-toggle>
                    <lib-button-toggle value="withdraw">Withdraw</lib-button-toggle>
                </lib-button-toggle-group>
                <div style="--lib-button-toggle-radius:0px">
                    <lib-button-toggle-group value="add" aria-label="Themed" class="themed-group">
                        <lib-button-toggle value="add">Add</lib-button-toggle>
                        <lib-button-toggle value="withdraw">Withdraw</lib-button-toggle>
                    </lib-button-toggle-group>
                </div>
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect } = await import('storybook/test');
        const radius = (cls: string) =>
            getComputedStyle(canvasElement.querySelector(`.${cls}`)!).borderTopLeftRadius;
        await expect(radius('default-group')).toBe('8px');
        await expect(radius('themed-group')).toBe('0px');
    },
};
