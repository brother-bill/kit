import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGameMenuComponent } from './lib-game-menu.component';
import { LibGameMenuItemDirective } from './lib-game-menu-item.directive';
import { LibGameMenuRowDirective } from './lib-game-menu-row.directive';
import type { LibGameMenuOption } from './lib-game-menu.types';

/**
 * Inline always-visible game-style menu with a selection cursor, native ARIA
 * (@angular/aria Listbox: `role="listbox"` / `role="option"`, roving tabindex), and unified keyboard + gamepad input.
 *
 * `LibGamepadService` and `LibSoundFxService` are both `providedIn: 'root'`, so
 * no provider wiring is needed — the sound player is optional and no-ops when
 * absent. Each item gets its accessible name from its visible label, and the
 * panel is labeled via `ariaLabel`.
 *
 * Best viewed with the **retro** look from the toolbar.
 */
const OPTIONS: LibGameMenuOption[] = [
    { label: 'Continue', description: 'Resume your saved run' },
    { label: 'New Game', description: 'Start from the beginning' },
    { label: 'Options', description: 'Audio, controls, accessibility' },
    { label: 'Connection Lost', description: 'Reconnect to the server', disabled: true },
    { label: 'Quit', description: 'Return to the title screen' },
];

const meta: Meta<LibGameMenuComponent> = {
    title: 'Game/Game Menu',
    component: LibGameMenuComponent,
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [LibGameMenuComponent, LibGameMenuItemDirective, LibGameMenuRowDirective],
        }),
    ],
    argTypes: {
        ariaLabel: { control: 'text', description: 'Accessible name for the menu panel' },
        activeDescribedBy: {
            control: 'text',
            description: "Id of the element describing the active row (that row's aria-describedby)",
        },
        soundsEnabled: { control: 'boolean' },
        gamepadEnabled: { control: 'boolean' },
        keyboardEnabled: { control: 'boolean' },
        autoFocus: { control: 'boolean' },
        selected: { action: 'selected' },
        back: { action: 'back' },
        activeIndexChange: { action: 'activeIndexChange' },
    },
    args: {
        ariaLabel: 'Main menu',
        soundsEnabled: true,
        gamepadEnabled: true,
        keyboardEnabled: true,
        // Stories shouldn't steal focus from the docs/canvas chrome.
        autoFocus: false,
    },
    render: (args) => ({
        props: { ...args, options: OPTIONS },
        template: `
            <lib-game-menu
                [options]="options"
                [ariaLabel]="ariaLabel"
                [soundsEnabled]="soundsEnabled"
                [gamepadEnabled]="gamepadEnabled"
                [keyboardEnabled]="keyboardEnabled"
                [autoFocus]="autoFocus"
                (selected)="selected($event)"
                (back)="back()"
                (activeIndexChange)="activeIndexChange($event)" />
        `,
    }),
};

export default meta;
type Story = StoryObj<LibGameMenuComponent>;

export const Default: Story = {};

export const WithDisabledItem: Story = {
    args: { ariaLabel: 'Pause menu' },
};

const BAG: LibGameMenuOption<{ count: number }>[] = [
    { label: 'Oran Berry', value: { count: 3 } },
    { label: 'Max Elixir', value: { count: 1 } },
    {
        label: 'Sticky Orb',
        value: { count: 1 },
        refused: true,
        ariaLabel: 'Sticky Orb, x1, stuck: it cannot be used',
    },
];

/**
 * Rows with more than a label (`libGameMenuRow`): a name and a count at
 * either end. The refused row stays focusable and announced, and still
 * emits `selected` (with `option.refused`) so the host can say why.
 * `crossAxisNav` is off, as for a menu whose left/right turn a page.
 */
export const RichRows: Story = {
    args: { ariaLabel: 'Bag' },
    // No baseline yet: baselines are cut in the VRT container
    // (scripts/vrt-in-container.sh), which this change was not made in.
    parameters: { vrt: { disable: true } },
    render: (args) => ({
        props: { ...args, options: BAG },
        template: `
            <lib-game-menu
                [options]="options"
                [ariaLabel]="ariaLabel"
                [crossAxisNav]="false"
                [autoFocus]="autoFocus"
                (selected)="selected($event)">
                <ng-template [libGameMenuRow]="options" let-row>
                    <span>{{ row.label }}</span>
                    <span>x{{ row.value?.count }}</span>
                </ng-template>
            </lib-game-menu>
        `,
    }),
};

/**
 * An info line under the list that follows the cursor. Its id goes in as
 * `activeDescribedBy`, so the active row (and only it) is described by it
 * and a screen reader hears the line along with the row.
 */
export const DescribedActiveRow: Story = {
    args: { ariaLabel: 'Main menu' },
    // No baseline yet, as for RichRows.
    parameters: { vrt: { disable: true } },
    render: (args) => ({
        props: { ...args, options: OPTIONS, active: 0 },
        template: `
            <lib-game-menu
                [options]="options"
                [ariaLabel]="ariaLabel"
                [autoFocus]="autoFocus"
                activeDescribedBy="game-menu-story-info"
                [(activeIndex)]="active"
                (selected)="selected($event)" />
            <p id="game-menu-story-info">{{ options[active].description }}</p>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, userEvent, waitFor } = await import('storybook/test');
        const rows = Array.from(canvasElement.querySelectorAll<HTMLElement>('.lib-game-menu-item'));
        const info = canvasElement.querySelector<HTMLElement>('#game-menu-story-info')!;
        await expect(rows[0].getAttribute('aria-describedby')).toBe(info.id);

        rows[0].focus();
        await userEvent.keyboard('{ArrowDown}');
        await waitFor(() => expect(rows[1].getAttribute('aria-describedby')).toBe(info.id));
        await expect(rows[0].hasAttribute('aria-describedby')).toBe(false);
        await expect(info.textContent).toBe('Start from the beginning');
    },
};
