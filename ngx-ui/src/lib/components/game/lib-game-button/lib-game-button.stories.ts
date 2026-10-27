import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGameButtonDirective } from './lib-game-button.directive';

/**
 * `libGameBtn` is an attribute directive applied to a native `<button>` or `<a>`,
 * so it stays keyboard- and screen-reader-accessible by default. It adds the
 * `lib-game-btn` host class plus a `data-variant` attribute that the library SCSS
 * keys off; all visuals are driven by `--lib-game-btn-*` custom properties.
 *
 * Its states are the library's: focus is the game ring on `:focus` (so a
 * gamepad's programmatic focus paints it), drawn inset so a scroller cannot
 * clip it; selected is `aria-pressed="true"`; `variant="card"` is a choice
 * tile. Apps theme them with tokens and never restyle them per component.
 *
 * Best viewed with the **retro** look from the toolbar.
 */
const meta: Meta<LibGameButtonDirective> = {
    title: 'Game/Game Button',
    decorators: [moduleMetadata({ imports: [LibGameButtonDirective] })],
    tags: ['autodocs'],
    argTypes: {
        variant: {
            control: 'inline-radio',
            options: ['primary', 'secondary', 'ghost', 'card'],
            description: 'Visual variant exposed as `data-variant`',
        },
    },
    args: { variant: 'primary' },
    render: (args) => ({
        props: args,
        // Game UI sits on the game-menu backdrop, and the button's default
        // text/border color is coupled to it (--lib-game-btn-color falls back
        // to --lib-game-menu-color, which retro fixes at white against its
        // dark panel). Rendering on the raw catalog page background is
        // unrepresentative and fails axe contrast in retro/light.
        template: `
            <div style="background: var(--lib-game-menu-bg, #1a1a2e); padding: 1.5rem; display: inline-block;">
                <button libGameBtn [variant]="variant">Confirm</button>
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibGameButtonDirective>;

export const Primary: Story = {};
export const Secondary: Story = { args: { variant: 'secondary' } };
export const Ghost: Story = { args: { variant: 'ghost' } };

const onPanel = (body: string) => `
    <div style="background: var(--lib-game-menu-bg, #1a1a2e); padding: 1.5rem; display: inline-grid; gap: 0.75rem;">
        ${body}
    </div>
`;

/** A grid of choice tiles; the picked one binds `aria-pressed`. */
export const CardChoices: Story = {
    render: () => ({
        template: onPanel(`
            <div role="group" aria-label="Pick a side" style="display: grid; grid-template-columns: repeat(2, 10rem); gap: 0.75rem;">
                <button libGameBtn variant="card" aria-pressed="true"><strong>Red</strong><span>2.0x</span></button>
                <button libGameBtn variant="card" aria-pressed="false"><strong>Blue</strong><span>1.8x</span></button>
            </div>
        `),
    }),
};

/** `aria-pressed="true"` on a toggle: a border and a fill, not colour alone. */
export const Selected: Story = {
    render: () => ({
        template: onPanel(`
            <div style="display: flex; gap: 0.75rem;">
                <button libGameBtn variant="secondary" aria-pressed="true">Fast</button>
                <button libGameBtn variant="secondary" aria-pressed="false">Normal</button>
            </div>
        `),
    }),
};

/**
 * Focus moved from code, the way a gamepad moves it: the ring still paints
 * (`:focus`, not `:focus-visible`), inside the border box. The second row
 * wears `.lib-game-focus-strong`: a thicker ring framed in dark, which reads
 * apart from a selected card that is also focused.
 */
export const ProgrammaticFocus: Story = {
    render: () => ({
        template: onPanel(`
            <button libGameBtn variant="secondary" data-focus-me>Focused</button>
            <div class="lib-game-focus-strong" style="display: grid; grid-template-columns: repeat(2, 10rem); gap: 0.75rem;">
                <button libGameBtn variant="card" aria-pressed="true" data-focus-strong><strong>Red</strong><span>Selected and focused</span></button>
                <button libGameBtn variant="card" aria-pressed="true"><strong>Blue</strong><span>Selected</span></button>
            </div>
        `),
    }),
    play: async ({ canvasElement }) => {
        const { expect } = await import('storybook/test');
        const plain = canvasElement.querySelector<HTMLButtonElement>('[data-focus-me]')!;
        plain.focus();
        await expect(getComputedStyle(plain).outlineStyle).toBe('solid');
        await expect(getComputedStyle(plain).outlineOffset).toBe('-3px');
        const strong = canvasElement.querySelector<HTMLButtonElement>('[data-focus-strong]')!;
        strong.focus();
        await expect(getComputedStyle(strong).outlineWidth).toBe('3px');
        await expect(getComputedStyle(strong).boxShadow).toContain('inset');
    },
};

/**
 * In `.lib-game-focus-strong`, selected and focused differ in SHAPE, not only
 * colour: the selected card keeps its resting border and wears a stripe down
 * its left edge; the focused card wears the framed ring all round. A card
 * that is both shows the stripe over the frame (see Programmatic Focus).
 */
export const StrongSelectedVsFocused: Story = {
    render: () => ({
        template: onPanel(`
            <div class="lib-game-focus-strong" style="display: grid; grid-template-columns: repeat(2, 10rem); gap: 0.75rem;">
                <button libGameBtn variant="card" aria-pressed="true" data-selected><strong>Red</strong><span>Selected</span></button>
                <button libGameBtn variant="card" aria-pressed="false" data-focused><strong>Blue</strong><span>Focused</span></button>
            </div>
        `),
    }),
    play: async ({ canvasElement }) => {
        const { expect } = await import('storybook/test');
        const selected = canvasElement.querySelector<HTMLButtonElement>('[data-selected]')!;
        const focused = canvasElement.querySelector<HTMLButtonElement>('[data-focused]')!;
        focused.focus();
        // Focused: the framed ring, no stripe.
        await expect(getComputedStyle(focused).outlineStyle).toBe('solid');
        await expect(getComputedStyle(focused).outlineWidth).toBe('3px');
        // Selected, unfocused: no ring; a left stripe, and the resting border.
        await expect(getComputedStyle(selected).outlineStyle).toBe('none');
        await expect(getComputedStyle(selected).boxShadow).toContain('inset');
        await expect(getComputedStyle(selected).boxShadow).toMatch(/ 7px 0px 0px /);
        await expect(getComputedStyle(selected).borderTopColor).toBe(getComputedStyle(focused).borderTopColor);
    },
};

