import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGameTypedTextComponent } from './lib-game-typed-text.component';

/**
 * `lib-game-typed-text` reveals text one character at a time (RPG-style). Click
 * or press Enter/Space to skip ahead. It respects `prefers-reduced-motion` (and
 * the `instant` input) by rendering the full text immediately.
 *
 * The complete message is always present in an off-screen `aria-live` region so
 * screen readers announce it in full rather than character-by-character.
 * `LibSoundFxService` is `providedIn: 'root'` and no-ops without a player, so no
 * provider wiring is needed.
 *
 * Best viewed with the **retro** look from the toolbar.
 */
const meta: Meta<LibGameTypedTextComponent> = {
    title: 'Game/Typed Text',
    component: LibGameTypedTextComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibGameTypedTextComponent] })],
    argTypes: {
        text: { control: 'text', description: 'The full message to reveal' },
        charsPerSecond: { control: { type: 'number', min: 1, max: 120 } },
        pauseAtPunctuationMs: { control: { type: 'number', min: 0, max: 1000 } },
        instant: { control: 'boolean', description: 'Render the full text immediately' },
        skippable: { control: 'boolean', description: 'Allow click / Enter / Space to skip' },
        showCaret: { control: 'boolean' },
        caret: { control: 'text' },
        soundKey: { control: 'text', description: 'Sound key played per few chars (needs a player)' },
        done: { action: 'done', description: 'Emits when the reveal finishes' },
    },
    args: {
        text: 'A wild Pikachu appeared! It looks ready for a fight.',
        charsPerSecond: 40,
        pauseAtPunctuationMs: 180,
        instant: false,
        skippable: true,
        showCaret: true,
        caret: '▍',
        soundKey: null,
    },
    render: (args) => ({
        props: args,
        template: `
            <!-- Typed text inherits --lib-game-menu-color (white in retro), so it
                 must sit on the game-menu backdrop those tokens are paired with -->
            <div style="max-width: 360px; padding: 1rem; border-radius: 8px; background: var(--lib-game-menu-bg, #1a1a2e); color: var(--lib-game-menu-color, #ffffff);">
                <lib-game-typed-text
                    [text]="text"
                    [charsPerSecond]="charsPerSecond"
                    [pauseAtPunctuationMs]="pauseAtPunctuationMs"
                    [instant]="instant"
                    [skippable]="skippable"
                    [showCaret]="showCaret"
                    [caret]="caret"
                    [soundKey]="soundKey"
                    (done)="done()" />
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibGameTypedTextComponent>;

export const Typing: Story = {
    // The reveal is JS-driven (40 chars/s + punctuation pauses), so a
    // screenshot catches it at an arbitrary character count — `animations:
    // 'disabled'` freezes CSS animations, not timers. Instant covers the
    // fully-rendered look; this story exists for the motion itself.
    parameters: { vrt: { disable: true } },
};
export const Instant: Story = { args: { instant: true } };
