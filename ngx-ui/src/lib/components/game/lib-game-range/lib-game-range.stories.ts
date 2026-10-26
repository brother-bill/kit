import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGameRangeDirective } from './lib-game-range.directive';

/**
 * `libGameRange` is an attribute directive on a native `<input type="range">`,
 * so arrow keys, Home/End and a screen reader's slider semantics are the
 * browser's. It adds the `lib-game-range` class: accent and target size from
 * `--lib-game-range-*`, focus from the game ring (`--lib-game-ring-*`).
 *
 * Best viewed with the **retro** look from the toolbar.
 */
const meta: Meta<LibGameRangeDirective> = {
    title: 'Game/Game Range',
    decorators: [moduleMetadata({ imports: [LibGameRangeDirective] })],
    tags: ['autodocs'],
    render: () => ({
        template: `
            <div style="background: var(--lib-game-menu-bg, #1a1a2e); color: var(--lib-game-menu-color, #ffffff); padding: 1.5rem; display: inline-grid; gap: 0.5rem;">
                <label for="stake">Stake</label>
                <input id="stake" type="range" libGameRange min="0" max="100" value="40" />
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibGameRangeDirective>;

export const Default: Story = {};
