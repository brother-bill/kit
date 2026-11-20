import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibIconComponent } from '../../base/lib-icon/lib-icon.component';
import { LibGameActionBarItemDirective } from './lib-game-action-bar-item.directive';
import { LibGameActionBarComponent } from './lib-game-action-bar.component';

/** An 8×8 pixel-art PNG, as a game would supply its own icon art. */
const PIXEL_FACE =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAYAAADED76LAAAALklEQVR42mNggIL/Fxz+I2MGZIAhgCwGYyArQhHDphtFIUkmoDsQwx14HY7LmwCZkk9tWNa9NwAAAABJRU5ErkJggg==';

/** The same five actions in each story: a pixel-art PNG, icons, a pressed toggle and a disabled item. */
const ITEMS = `
    <button libGameActionBarItem label="Emote" (click)="act('Emote')">
        <img [src]="face" alt="" />
    </button>
    <button libGameActionBarItem label="Rotate left" (click)="act('Rotate left')">
        <lib-icon name="rotate_left" />
    </button>
    <button libGameActionBarItem label="Rotate right" (click)="act('Rotate right')">
        <lib-icon name="rotate_right" />
    </button>
    <button libGameActionBarItem label="Lock" [pressed]="true" (click)="act('Lock')">
        <lib-icon name="lock" />
    </button>
    <button libGameActionBarItem label="Copy" (click)="act('Copy')">
        <lib-icon name="content_copy" />
    </button>
    <button libGameActionBarItem label="Edit" disabled>
        <lib-icon name="edit" />
    </button>
    <button libGameActionBarItem label="Remove" (click)="act('Remove')">
        <lib-icon name="delete" />
    </button>
`;

const SCENE = 'background: var(--lib-game-menu-bg, #1a1a2e); color: var(--lib-game-menu-color, #ffffff); padding: 0.5rem;';

/**
 * `lib-game-action-bar` is a compact toolbar of square icon buttons, one Tab
 * stop: the arrows (and Home/End) walk it, skipping a disabled item and
 * wrapping; Escape emits `dismiss`. Each item's `label` is its accessible
 * name and its tooltip. When the bar is wider than its box it scrolls
 * sideways with the scroll strip's page arrows, and focus scrolls it.
 *
 * Best viewed with the **retro** look from the toolbar.
 */
const meta: Meta<LibGameActionBarComponent> = {
    title: 'Game/Game Action Bar',
    decorators: [
        moduleMetadata({ imports: [LibGameActionBarComponent, LibGameActionBarItemDirective, LibIconComponent] }),
    ],
    tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<LibGameActionBarComponent>;

const props = { face: PIXEL_FACE, act: (_label: string) => undefined };

/** A wide box: every item fits, so there are no page arrows. "Lock" is a pressed toggle; "Edit" is disabled and skipped. */
export const WideFit: Story = {
    render: () => ({
        props,
        template: `
            <div style="${SCENE} width: 560px; max-width: 100%;">
                <lib-game-action-bar ariaLabel="Piece">${ITEMS}</lib-game-action-bar>
            </div>
        `,
    }),
};

/** A phone-narrow box: the bar keeps its items square and scrolls, with the strip's page arrows at each end. */
export const NarrowOverflow: Story = {
    render: () => ({
        props,
        template: `
            <div style="${SCENE} width: 220px;">
                <lib-game-action-bar ariaLabel="Piece">${ITEMS}</lib-game-action-bar>
            </div>
        `,
    }),
};

/**
 * Anchored: the bar sits centred above a point of its positioned parent
 * (here a piece near the top-left of a board), clamped inside it, and
 * flipped below because there is no room above.
 */
export const Anchored: Story = {
    render: () => ({
        props: { ...props, anchor: { x: 40, y: 30 } },
        template: `
            <div style="${SCENE} position: relative; width: 360px; height: 200px; box-sizing: border-box;">
                <span style="position: absolute; left: 28px; top: 18px; width: 24px; height: 24px; background: currentColor;" aria-hidden="true"></span>
                <lib-game-action-bar ariaLabel="Piece" [anchor]="anchor">${ITEMS}</lib-game-action-bar>
            </div>
        `,
    }),
};
