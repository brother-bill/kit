import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGameButtonDirective } from '../lib-game-button/lib-game-button.directive';
import { LibGameCountComponent } from './lib-game-count.component';

const PANEL =
    'background: var(--lib-game-menu-bg, #1a1a2e); color: var(--lib-game-menu-color, #ffffff);' +
    ' padding: 1.5rem; display: inline-flex; gap: 1.5rem; align-items: center;';

/**
 * `lib-game-count` is a count of things waiting on the player: a framed pill
 * with the number in it, nothing at 0, and "99+" above 99. It is
 * `aria-hidden`; the control it sits on says the exact count in its own
 * accessible name.
 *
 * Its look is `--lib-game-count-bg`, `-color`, `-border-color`,
 * `-font-family` and `-text-floor`. Best viewed with the **retro** look.
 */
const meta: Meta<LibGameCountComponent> = {
    title: 'Game/Game Count',
    component: LibGameCountComponent,
    decorators: [moduleMetadata({ imports: [LibGameCountComponent, LibGameButtonDirective] })],
    tags: ['autodocs'],
    args: { count: 3 },
    argTypes: { count: { control: { type: 'number', min: 0 } } },
    // No committed VRT baselines yet: they are captured in the canonical
    // container (scripts/vrt-in-container.sh update, or vrt.yml with
    // update_baselines=true), and this opt-out comes off with them.
    parameters: { vrt: { disable: true } },
};

export default meta;
type Story = StoryObj<LibGameCountComponent>;

/** One count on its own: change `count` to see 0 (nothing), 9, 10 and 100 (99+). */
export const Default: Story = {
    render: args => ({
        props: args,
        template: `<div style="${PANEL}"><lib-game-count [count]="count" /></div>`,
    }),
};

/** One, two and three digits, and past the cap. */
export const Widths: Story = {
    render: () => ({
        template: `
            <div style="${PANEL}">
                <lib-game-count [count]="1" />
                <lib-game-count [count]="42" />
                <lib-game-count [count]="99" />
                <lib-game-count [count]="250" />
            </div>
        `,
    }),
};

/** In a button's row, and over a button's corner; each button names the count itself. */
export const OnAButton: Story = {
    render: () => ({
        template: `
            <div style="${PANEL}">
                <button libGameBtn variant="secondary" type="button" aria-label="Friends, 2 requests waiting">
                    Friends <lib-game-count [count]="2" />
                </button>
                <span style="position: relative; display: inline-flex;">
                    <button libGameBtn variant="secondary" type="button" aria-label="Open chat, 120 unread">Chat</button>
                    <lib-game-count [count]="120" style="position: absolute; top: -0.5em; right: -0.5em;" />
                </span>
            </div>
        `,
    }),
};

/** An app's own colors through the tokens. */
export const Themed: Story = {
    render: () => ({
        template: `
            <div style="${PANEL} --lib-game-count-bg: #80d8ff; --lib-game-count-color: #0b1633; --lib-game-count-border-color: #000000;">
                <lib-game-count [count]="5" />
            </div>
        `,
    }),
};
