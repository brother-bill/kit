import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGameButtonDirective } from '../lib-game-button/lib-game-button.directive';
import { type LibGamePopoverAnchor, LibGamePopoverComponent } from './lib-game-popover.component';

const SCENE =
    'position: relative; box-sizing: border-box; width: 420px; max-width: 100%; height: 260px;' +
    ' background: var(--lib-game-menu-bg, #1a1a2e); color: var(--lib-game-menu-color, #ffffff);';

/** A sprite's on-screen box, drawn where a canvas game would paint it. */
const sprite = (box: { left: number; top: number; right: number; bottom: number }) =>
    `<span aria-hidden="true" style="position: absolute; left: ${box.left}px; top: ${box.top}px;` +
    ` width: ${box.right - box.left}px; height: ${box.bottom - box.top}px; background: currentColor;"></span>`;

/** A player card's content; `id` names the dialog, so each story gets its own (autodocs shows them on one page). */
const card = (id: string, title = 'Explorer · Gold rank') => `
    <h3 id="${id}" style="margin: 0 0 0.25em; font-size: 1.125em;">Ember</h3>
    <p style="margin: 0 0 0.75em;">${title}</p>
    <div style="display: flex; gap: 0.5em; flex-wrap: wrap;">
        <button libGameBtn (click)="act('Invite')">Invite</button>
        <button libGameBtn variant="secondary" (click)="act('Spar')">Spar</button>
    </div>
`;

/**
 * `lib-game-popover` is a small game-styled card anchored to a point or a
 * box: a player card beside a sprite on a canvas, a tile's details. It is a
 * non-modal dialog named by its heading (`ariaLabelledby`); Escape inside it
 * emits `dismiss`, and the host removes it. With `focusOnOpen` focus moves
 * to its first control, and returns to where it was when it closes.
 *
 * Placement is the action bar's: centred above the anchor, flipped below
 * when there is no room, clamped inside the positioned parent. Sizes are in
 * `em`, so it follows the host's font size.
 *
 * Best viewed with the **retro** look from the toolbar.
 */
const meta: Meta<LibGamePopoverComponent> = {
    title: 'Game/Game Popover',
    decorators: [moduleMetadata({ imports: [LibGamePopoverComponent, LibGameButtonDirective] })],
    tags: ['autodocs'],
    // No committed VRT baselines yet: they are captured in the canonical
    // container (scripts/vrt-in-container.sh update, or vrt.yml with
    // update_baselines=true), and this opt-out comes off with them.
    parameters: { vrt: { disable: true } },
};

export default meta;
type Story = StoryObj<LibGamePopoverComponent>;

const act = (_label: string) => undefined;

function scene(id: string, box: { left: number; top: number; right: number; bottom: number }, extra = '') {
    const anchor: LibGamePopoverAnchor = box;
    return {
        props: { act, anchor },
        template: `
            <div style="${SCENE} ${extra}">
                ${sprite(box)}
                <lib-game-popover [anchor]="anchor" ariaLabelledby="${id}">${card(id)}</lib-game-popover>
            </div>
        `,
    };
}

/** Anchored to a sprite's box in the middle of the stage: the card sits centred above it. */
export const Anchored: Story = {
    render: () => scene('popover-anchored-name', { left: 194, top: 170, right: 226, bottom: 202 }),
};

/** A sprite near the top: there is no room above, so the card flips below the sprite's bottom edge. */
export const Flipped: Story = {
    render: () => scene('popover-flipped-name', { left: 194, top: 16, right: 226, bottom: 48 }),
};

/** A sprite at the right edge: the card is pulled in to stay inside the stage rather than spill off it. */
export const Clamped: Story = {
    render: () => scene('popover-clamped-name', { left: 384, top: 170, right: 416, bottom: 202 }),
};

/**
 * Long text at 200% font size: every size is in `em`, so padding, border
 * and the 20em max width grow with it; the card is never wider than the
 * stage, and when it is taller it is pinned to the top and scrolls.
 */
export const LongTextLargeFont: Story = {
    render: () => {
        const id = 'popover-long-name';
        const anchor: LibGamePopoverAnchor = { left: 194, top: 200, right: 226, bottom: 232 };
        return {
            props: { act, anchor },
            template: `
                <div style="${SCENE} font-size: 200%; height: 420px; width: 520px;">
                    ${sprite(anchor)}
                    <lib-game-popover [anchor]="anchor" ariaLabelledby="${id}">
                        ${card(id, 'Explorer · Gold rank · Has cleared every mystery dungeon in the northern reaches without fainting once')}
                    </lib-game-popover>
                </div>
            `,
        };
    },
};
