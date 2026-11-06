import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGameButtonDirective } from '../lib-game-button/lib-game-button.directive';
import { LibGameScrollStripComponent } from './lib-game-scroll-strip.component';

/**
 * `lib-game-scroll-strip` holds a one-line header bar or chip row. When its
 * items are wider than the box it scrolls sideways and shows an arrow at
 * each end that pages it; when they fit there are no arrows and it is a
 * plain row. Tab or a d-pad walk onto an item out of view scrolls the strip
 * to it, so the arrows are a pointer shortcut, not tab stops.
 *
 * Best viewed with the **retro** look from the toolbar.
 */
const meta: Meta<LibGameScrollStripComponent> = {
    title: 'Game/Game Scroll Strip',
    decorators: [moduleMetadata({ imports: [LibGameScrollStripComponent, LibGameButtonDirective] })],
    tags: ['autodocs'],
    render: () => ({
        template: `
            <div style="background: var(--lib-game-menu-bg, #1a1a2e); color: var(--lib-game-menu-color, #ffffff); padding: 0.5rem; display: grid; gap: 1rem; width: 320px; max-width: 100%;">
                <div style="height: 2.75rem; display: flex;">
                    <lib-game-scroll-strip style="flex: 1;" prevLabel="Scroll back" nextLabel="Scroll on">
                        <span>Arena</span>
                        <span>Bout 3 of 6</span>
                        <span class="lib-game-scroll-strip__grow"></span>
                        <button libGameBtn variant="secondary">Pause (P)</button>
                        <span>♥♥ Hearts 2 of 2</span>
                        <span>Purse 450</span>
                        <button libGameBtn variant="secondary">Kit (K)</button>
                        <button libGameBtn variant="secondary">Log (L)</button>
                        <button libGameBtn variant="secondary">How to play</button>
                    </lib-game-scroll-strip>
                </div>
                <div style="height: 2.75rem; display: flex;">
                    <lib-game-scroll-strip style="flex: 1;">
                        <span>Arena</span>
                        <span class="lib-game-scroll-strip__grow"></span>
                        <button libGameBtn variant="secondary">Leave</button>
                    </lib-game-scroll-strip>
                </div>
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibGameScrollStripComponent>;

/** The first strip overflows a phone-width box and shows its arrows; the second fits and shows none. */
export const Default: Story = {};
