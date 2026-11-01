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
 * 8px. `--lib-button-toggle-selected-focus-color` recolours the ring on a
 * selected toggle; unset, material draws on-primary inside the fill and retro
 * primary outside it, both visible. Asserted in a real browser because jsdom
 * does not resolve `var()`; the themed host is not a look, so no VRT baseline.
 */
export const ShapeTokens: Story = {
    parameters: { playGate: true, vrt: { disable: true } },
    render: () => ({
        template: `
            <div style="display:grid;gap:16px;justify-items:start">
                <button type="button" class="focus-start">Start keyboard check</button>
                <lib-button-toggle-group value="add" aria-label="Default" class="default-group">
                    <lib-button-toggle value="add">Add</lib-button-toggle>
                    <lib-button-toggle value="withdraw">Withdraw</lib-button-toggle>
                </lib-button-toggle-group>
                <div style="--lib-button-toggle-radius:0px;--lib-button-toggle-selected-focus-color:rgb(123, 45, 67)">
                    <lib-button-toggle-group value="add" aria-label="Themed" class="themed-group">
                        <lib-button-toggle value="add">Add</lib-button-toggle>
                        <lib-button-toggle value="withdraw">Withdraw</lib-button-toggle>
                    </lib-button-toggle-group>
                </div>
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, userEvent } = await import('storybook/test');
        const retro = document.documentElement.classList.contains('look-retro');
        const focus = retro
            ? { style: 'dashed', offset: '2px' }
            : { style: 'solid', offset: '-2px' };
        const radius = (cls: string) =>
            getComputedStyle(canvasElement.querySelector(`.${cls}`)!).borderTopLeftRadius;
        await expect(radius('default-group')).toBe('8px');
        await expect(radius('themed-group')).toBe('0px');
        await userEvent.click(canvasElement.querySelector<HTMLButtonElement>('.focus-start')!);
        const buttons = canvasElement.querySelectorAll<HTMLButtonElement>('.lib-button-toggle__btn');
        const primary = getComputedStyle(buttons[0]).backgroundColor;
        const selectedText = getComputedStyle(buttons[0]).color;
        for (const [index, button] of Array.from(buttons).entries()) {
            await userEvent.tab();
            await expect(button).toHaveFocus();
            await expect(button.matches(':focus-visible')).toBe(true);
            const style = getComputedStyle(button);
            // Selected: the themed colour, or the look's visible default — on-primary
            // inside material's inset ring, primary around retro's outset one.
            const selectedRing = retro ? primary : selectedText;
            const expectedRing = index === 2 ? 'rgb(123, 45, 67)' : index % 2 === 0 ? selectedRing : primary;
            await expect(style.outlineColor).toBe(expectedRing);
            await expect(style.outlineWidth).toBe('2px');
            await expect(style.outlineStyle).toBe(focus.style);
            await expect(style.outlineOffset).toBe(focus.offset);
            await expect(button.getAttribute('aria-checked')).toBe(index % 2 === 0 ? 'true' : 'false');
            if (index % 2 === 0) {
                await expect(style.backgroundColor).toBe(primary);
                await expect(style.color).toBe(selectedText);
            }
        }
        // Space selects the focused native button; focus colour follows selection.
        await userEvent.keyboard(' ');
        await expect(buttons[3]).toHaveAttribute('aria-checked', 'true');
        await expect(getComputedStyle(buttons[3]).outlineColor).toBe('rgb(123, 45, 67)');
    },
};
