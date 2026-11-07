import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGameCheckboxDirective, LibGameChoiceDirective, LibGameRadioDirective } from './lib-game-choice.directive';

/**
 * `libGameChoice` is a `<label>` row around a native
 * `<input type="checkbox" libGameCheckbox>` or `<input type="radio" libGameRadio>`.
 * The input stays native (Space toggles, the arrows move a radio group, a
 * screen reader hears a checkbox or a radio) and Enter presses it too. The
 * row is the hit area, at least 44px tall, and draws the game focus ring
 * while its input has focus; the box is 1.5em of the row's text. Tokens:
 * `--lib-game-choice-*` for the row, `--lib-game-check-*` for the box.
 *
 * Best viewed with the **retro** look from the toolbar.
 */
const meta: Meta<LibGameChoiceDirective> = {
    title: 'Game/Game Choice',
    decorators: [moduleMetadata({ imports: [LibGameChoiceDirective, LibGameCheckboxDirective, LibGameRadioDirective] })],
    tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<LibGameChoiceDirective>;

// Game UI sits on the game-menu backdrop, whose text color it inherits.
const onPanel = (body: string) => `
    <div style="background: var(--lib-game-menu-bg, #1a1a2e); color: var(--lib-game-menu-color, #ffffff); padding: 1.5rem; display: grid; gap: 0.5rem; width: 22rem;">
        ${body}
    </div>
`;

/** Settings toggles: the whole row toggles, its state in words beside the box. */
export const Checkboxes: Story = {
    render: () => ({
        template: onPanel(`
            <label libGameChoice>
                <input type="checkbox" libGameCheckbox />
                <span style="flex: 1">Reduce motion</span>
                <span aria-hidden="true">Off</span>
            </label>
            <label libGameChoice>
                <input type="checkbox" libGameCheckbox checked />
                <span style="flex: 1">Always daytime</span>
                <span aria-hidden="true">On</span>
            </label>
            <label libGameChoice>
                <input type="checkbox" libGameCheckbox disabled />
                <span style="flex: 1">Team Talk (not in a party)</span>
            </label>
        `),
    }),
};

/** One group, an even grid of rows: every option the same width, one type size. */
export const RadioGrid: Story = {
    render: () => ({
        template: onPanel(`
            <span id="story-speed-label">Text speed</span>
            <div role="radiogroup" aria-labelledby="story-speed-label" style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.25rem;">
                <label libGameChoice><input type="radio" libGameRadio name="story-speed" value="slow" />Slow</label>
                <label libGameChoice><input type="radio" libGameRadio name="story-speed" value="normal" checked />Normal</label>
                <label libGameChoice><input type="radio" libGameRadio name="story-speed" value="fast" />Fast</label>
            </div>
        `),
    }),
};

/**
 * Focus moved from code, the way a gamepad moves it: the ROW paints the
 * ring (`:focus-within`, inset), the box inside it none.
 */
export const ProgrammaticFocus: Story = {
    render: () => ({
        template: onPanel(`
            <label libGameChoice data-row>
                <input type="checkbox" libGameCheckbox data-focus-me />
                <span style="flex: 1">Reduce motion</span>
            </label>
            <div role="radiogroup" aria-label="Volume" style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.25rem;">
                <label libGameChoice><input type="radio" libGameRadio name="story-volume" value="low" checked />Low</label>
                <label libGameChoice><input type="radio" libGameRadio name="story-volume" value="high" />High</label>
            </div>
        `),
    }),
    play: async ({ canvasElement }) => {
        const { expect } = await import('storybook/test');
        const box = canvasElement.querySelector<HTMLInputElement>('[data-focus-me]')!;
        const row = canvasElement.querySelector<HTMLElement>('[data-row]')!;
        box.focus();
        await expect(getComputedStyle(row).outlineStyle).toBe('solid');
        await expect(getComputedStyle(row).outlineOffset).toBe('-3px');
        await expect(getComputedStyle(box).outlineStyle).toBe('none');
        await expect(row.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    },
};
