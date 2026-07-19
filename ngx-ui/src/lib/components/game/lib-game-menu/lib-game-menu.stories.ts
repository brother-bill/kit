import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGameMenuComponent } from './lib-game-menu.component';
import { LibGameMenuItemDirective } from './lib-game-menu-item.directive';
import type { LibGameMenuOption } from './lib-game-menu.types';

/**
 * Inline always-visible game-style menu with a selection cursor, native ARIA
 * (@angular/aria Listbox: `role="listbox"` / `role="option"`, roving tabindex), and unified keyboard + gamepad input.
 *
 * `LibGamepadService` and `LibSoundFxService` are both `providedIn: 'root'`, so
 * no provider wiring is needed — the sound player is optional and no-ops when
 * absent. Each item gets its accessible name from its visible label, and the
 * panel is labelled via `ariaLabel`.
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
        moduleMetadata({ imports: [LibGameMenuComponent, LibGameMenuItemDirective] }),
    ],
    argTypes: {
        ariaLabel: { control: 'text', description: 'Accessible name for the menu panel' },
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
