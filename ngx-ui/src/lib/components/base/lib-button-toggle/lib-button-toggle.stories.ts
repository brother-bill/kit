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
 * 8px. `--lib-button-toggle-selected-focus-color` recolors the ring on a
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
            // Selected: the themed color, or the look's visible default — on-primary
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
        // Space selects the focused native button; focus color follows selection.
        await userEvent.keyboard(' ');
        await expect(buttons[3]).toHaveAttribute('aria-checked', 'true');
        await expect(getComputedStyle(buttons[3]).outlineColor).toBe('rgb(123, 45, 67)');
    },
};

// Game UI sits on the game-menu backdrop, as libGameBtn's stories do: the
// game tokens' text and edge colors are coupled to it (retro fixes them at
// white), so the raw catalog page is unrepresentative and fails axe there.
const onGamePanel = (body: string) => `
    <div style="background: var(--lib-game-menu-bg, #1a1a2e); padding: 1.5rem; display: inline-grid; gap: 1rem; justify-items: start;">
        ${body}
    </div>
`;

/**
 * `variant="game"` draws each option as a game button from the
 * `--lib-game-btn-*` tokens (styles/components/_game-toggle.scss): the
 * selected option is the `aria-pressed` `libGameBtn` look, focus is the game
 * ring on `:focus`. The second group is a compact panel
 * (`--lib-game-btn-min-height: 0px`, a tight padding) with a disabled option:
 * its options still keep the 24px target floor (WCAG 2.2 SC 2.5.8).
 *
 * Best viewed with the **retro** look from the toolbar.
 */
export const Game: Story = {
    render: () => ({
        template: onGamePanel(`
            <lib-button-toggle-group variant="game" value="town" aria-label="Chat channel">
                <lib-button-toggle value="team">Team</lib-button-toggle>
                <lib-button-toggle value="town">Town</lib-button-toggle>
                <lib-button-toggle value="friends">Friends</lib-button-toggle>
            </lib-button-toggle-group>
            <div style="--lib-game-btn-min-height: 0px; --lib-game-toggle-padding: 0 6px; font-size: 12px;">
                <lib-button-toggle-group variant="game" value="team" aria-label="Compact chat channel">
                    <lib-button-toggle value="team">Team</lib-button-toggle>
                    <lib-button-toggle value="town">Town</lib-button-toggle>
                    <lib-button-toggle value="friends" disabled>Friends</lib-button-toggle>
                </lib-button-toggle-group>
            </div>
        `),
    }),
};

/**
 * The resting chat panel: `tabindex="-1"` on the group reaches every option,
 * so Tab passes over them, while focus moved from code (a gamepad, or the
 * panel waking) still gets the game ring, the arrows still move the
 * selection, and Enter and Space still press. Asserted in a real browser
 * (jsdom has no `:focus` styles and does not click a button on Enter); it
 * ends with focus inside the group, so no VRT baseline.
 */
export const GameKeyboard: Story = {
    parameters: { playGate: true, vrt: { disable: true } },
    render: () => ({
        template: onGamePanel(`
            <button type="button" class="before">Before</button>
            <lib-button-toggle-group variant="game" value="team" tabindex="-1" aria-label="Chat channel">
                <lib-button-toggle value="team">Team</lib-button-toggle>
                <lib-button-toggle value="town">Town</lib-button-toggle>
                <lib-button-toggle value="friends">Friends</lib-button-toggle>
            </lib-button-toggle-group>
            <button type="button" class="after">After</button>
            <div style="--lib-game-btn-min-height: 0px; --lib-game-toggle-padding: 0px; font-size: 8px;">
                <lib-button-toggle-group variant="game" value="a" aria-label="Tiny">
                    <lib-button-toggle value="a">A</lib-button-toggle>
                    <lib-button-toggle value="b">B</lib-button-toggle>
                </lib-button-toggle-group>
            </div>
        `),
    }),
    play: async ({ canvasElement }) => {
        const { expect, userEvent } = await import('storybook/test');
        const [group, tiny] = Array.from(canvasElement.querySelectorAll<HTMLElement>('lib-button-toggle-group'));
        const [team, town, friends] = Array.from(group.querySelectorAll<HTMLButtonElement>('.lib-button-toggle__btn'));
        const checked = () =>
            [team, town, friends].map(button => button.getAttribute('aria-checked'));

        // The target floor holds with no min-height and no padding.
        for (const button of Array.from(tiny.querySelectorAll<HTMLButtonElement>('.lib-button-toggle__btn'))) {
            const box = button.getBoundingClientRect();
            await expect(box.height).toBeGreaterThanOrEqual(24);
            await expect(box.width).toBeGreaterThanOrEqual(24);
        }

        // Selected is the selected fill AND edge, not the resting ones.
        const rest = getComputedStyle(town);
        const picked = getComputedStyle(team);
        await expect(picked.backgroundColor).not.toBe(rest.backgroundColor);
        await expect(picked.borderTopColor).not.toBe(rest.borderTopColor);
        await expect(picked.borderTopStyle).toBe('solid');

        // Out of the tab order: Tab goes from Before straight to After.
        canvasElement.querySelector<HTMLButtonElement>('.before')!.focus();
        await userEvent.tab();
        await expect(canvasElement.querySelector('.after')).toHaveFocus();
        await expect(group).not.toHaveAttribute('tabindex');

        // Focus from code paints the game ring, inset.
        team.focus();
        await expect(getComputedStyle(team).outlineStyle).toBe('solid');
        await expect(getComputedStyle(team).outlineOffset).toBe('-3px');

        // The arrows move focus and the selection.
        await userEvent.keyboard('{ArrowRight}');
        await expect(town).toHaveFocus();
        await expect(checked()).toEqual(['false', 'true', 'false']);

        // Enter and Space press the focused option.
        friends.focus();
        await userEvent.keyboard('{Enter}');
        await expect(checked()).toEqual(['false', 'false', 'true']);
        team.focus();
        await userEvent.keyboard(' ');
        await expect(checked()).toEqual(['true', 'false', 'false']);
        for (const button of [team, town, friends]) {
            await expect(button.tabIndex).toBe(-1);
        }
    },
};
