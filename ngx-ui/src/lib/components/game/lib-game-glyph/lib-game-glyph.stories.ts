import { signal } from '@angular/core';
import type { Decorator, Meta, StoryObj } from '@storybook/angular';
import { applicationConfig, moduleMetadata } from '@storybook/angular';
import { LibGamepadService } from '../../../services/gamepad/lib-gamepad.service';
import type { LibGamepadActionMapping, LibGamepadDeviceFamily } from '../../../services/gamepad/lib-gamepad.types';
import { LibGamepadButton, LibGamepadInputDevice } from '../../../services/gamepad/lib-gamepad.types';
import { LibGameGlyphComponent } from './lib-game-glyph.component';

const BINDINGS: ReadonlyMap<string, LibGamepadActionMapping> = new Map([
    ['confirm', { keyboard: ['enter'], gamepad: { buttons: [LibGamepadButton.A] } }],
    ['back', { keyboard: ['escape'], gamepad: { buttons: [LibGamepadButton.B] } }],
    ['up', { keyboard: ['arrowup'], gamepad: { buttons: [LibGamepadButton.DPAD_UP] } }],
    ['jump', { keyboard: [' '], gamepad: { buttons: [LibGamepadButton.Y] } }],
    ['map', { keyboard: ['m'], gamepad: { buttons: [LibGamepadButton.SELECT] } }],
]);

/**
 * Each story fakes the one thing the glyph reads, `LibGamepadService`'s
 * `lastDevice`, `deviceFamily` and `bindings`, from `parameters.gamepad`:
 * a real pad cannot be plugged into a screenshot, and a real keypress in
 * the canvas must not flip it mid-capture.
 */
const withGamepad: Decorator = (storyFn, context) => {
    const { device, family } = context.parameters['gamepad'] as {
        device: LibGamepadInputDevice;
        family: LibGamepadDeviceFamily;
    };
    const fake = {
        lastDevice: signal(device),
        deviceFamily: signal(family),
        bindings: signal(BINDINGS),
    };
    return applicationConfig({
        providers: [{ provide: LibGamepadService, useValue: fake }],
    })(storyFn, context);
};

const PAD_BUTTONS = [
    LibGamepadButton.A,
    LibGamepadButton.B,
    LibGamepadButton.X,
    LibGamepadButton.Y,
    LibGamepadButton.LB,
    LibGamepadButton.RB,
    LibGamepadButton.LT,
    LibGamepadButton.RT,
    LibGamepadButton.SELECT,
    LibGamepadButton.START,
    LibGamepadButton.L3,
    LibGamepadButton.R3,
    LibGamepadButton.META,
    LibGamepadButton.DPAD_UP,
    LibGamepadButton.DPAD_DOWN,
    LibGamepadButton.DPAD_LEFT,
    LibGamepadButton.DPAD_RIGHT,
];

const ROW = 'display: flex; flex-wrap: wrap; align-items: center;';
const ALL = `${ROW} gap: 0.5rem; margin: 0; padding: 0; list-style: none;`;

/** A prompt bar (decorative glyphs beside their words), then every glyph on its own, named. */
const PROMPTS = `
    <p class="glyph-story__prompts" style="${ROW} gap: 1.5rem; margin: 0 0 1rem;">
        <span><lib-game-glyph action="confirm" decorative /> Confirm</span>
        <span><lib-game-glyph action="back" decorative /> Back</span>
        <span><lib-game-glyph action="jump" decorative /> Jump</span>
    </p>
`;

const padStory = (family: LibGamepadDeviceFamily): Story => ({
    parameters: { gamepad: { device: LibGamepadInputDevice.GAMEPAD, family } },
    render: () => ({
        props: { buttons: PAD_BUTTONS },
        template: `
            ${PROMPTS}
            <ul class="glyph-story__all" style="${ALL}" aria-label="Every button">
                @for (b of buttons; track b) {
                    <li><lib-game-glyph [button]="b" /></li>
                }
            </ul>
        `,
    }),
});

/**
 * `<lib-game-glyph>` shows an input the way the player's device prints it:
 * a keycap after a keypress, the pad's own button after a pad press, in
 * the active pad's family (Xbox, PlayStation, Nintendo, or a positional
 * diamond on a pad of unknown make). Give it an `action` (its first binding
 * on the current device, so a remap shows at once) or a pad `button`.
 *
 * Next to words that already say what the input does it is `decorative`,
 * hidden from screen readers (the prompt bar in each story). On its own it
 * is a named image: "A button", "Cross button", "Enter key", translatable
 * through the app's ngx-translate under `lib_game_glyph.*`. It is never
 * focusable: it labels a control, it is not one.
 */
const meta: Meta<LibGameGlyphComponent> = {
    title: 'Game/Game Glyph',
    component: LibGameGlyphComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibGameGlyphComponent] }), withGamepad],
    parameters: { gamepad: { device: LibGamepadInputDevice.KEYBOARD, family: 'generic' } },
};

export default meta;
type Story = StoryObj<LibGameGlyphComponent>;

/** After a keypress: each action's first bound key. */
export const Keyboard: Story = {
    render: () => ({
        template: `
            ${PROMPTS}
            <ul class="glyph-story__all" style="${ALL}" aria-label="Every binding">
                <li><lib-game-glyph action="confirm" /></li>
                <li><lib-game-glyph action="back" /></li>
                <li><lib-game-glyph action="up" /></li>
                <li><lib-game-glyph action="jump" /></li>
                <li><lib-game-glyph action="map" /></li>
            </ul>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect } = await import('storybook/test');
        const named = canvasElement.querySelectorAll('.glyph-story__all lib-game-glyph');
        await expect([...named].map(g => g.getAttribute('aria-label'))).toEqual([
            'Enter key',
            'Escape key',
            'Up arrow key',
            'Space key',
            'M key',
        ]);
        await expect(canvasElement.querySelector('.glyph-story__prompts lib-game-glyph')?.getAttribute('aria-hidden')).toBe('true');
    },
};

/** An Xbox pad: A/B/X/Y, bumpers and triggers, View and Menu. */
export const Xbox: Story = padStory('xbox');

/** A PlayStation pad: ✕/○/□/△, L1/R1/L2/R2, Create and Options. */
export const PlayStation: Story = padStory('playstation');

/** A Nintendo pad: the same positions print B/A/Y/X, so confirm (the bottom button) reads B. */
export const Nintendo: Story = padStory('nintendo');

/** A pad of unknown make: face buttons by position, a diamond with the pressed one filled. */
export const Generic: Story = padStory('generic');
