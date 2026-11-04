import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LIB_CHOICE_CARD, LibChoiceCardGroupComponent } from './lib-choice-card.component';

// A coin that drops into a jar, and a stack of bars that shrinks: each
// animation's first keyframe is the resting pose, and both run only while
// their card is hovered or has keyboard focus.
const art = `
    <style>
        .demo-coin {
            animation: demo-drop 1.4s var(--ui-motion-ease-standard) var(--ui-motion-loops) both;
            animation-play-state: var(--lib-choice-card-play-state, paused);
        }
        .demo-bar {
            transform-box: fill-box;
            transform-origin: bottom;
            animation: demo-shrink 1.4s var(--ui-motion-ease-standard) var(--ui-motion-loops) both;
            animation-play-state: var(--lib-choice-card-play-state, paused);
        }
        @keyframes demo-drop {
            0%, 15% { transform: translateY(0); opacity: 1; }
            55% { transform: translateY(14px); opacity: 1; }
            70%, 100% { transform: translateY(14px); opacity: 0; }
        }
        @keyframes demo-shrink {
            0%, 15% { transform: scaleY(1); }
            70%, 100% { transform: scaleY(0.35); }
        }
    </style>
`;

const savingsArt = `
    <svg libChoiceCardArt viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.5">
        <circle class="demo-coin" cx="24" cy="10" r="5" fill="currentColor" />
        <path d="M12 22h24v16a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4z" />
    </svg>`;

const debtArt = `
    <svg libChoiceCardArt viewBox="0 0 48 48" fill="currentColor">
        <rect class="demo-bar" x="10" y="12" width="8" height="28" rx="2" />
        <rect class="demo-bar" x="22" y="20" width="8" height="20" rx="2" />
        <rect class="demo-bar" x="34" y="28" width="8" height="12" rx="2" />
    </svg>`;

const kindCards = (maxWidth: string) => `
    ${art}
    <div style="max-width: ${maxWidth};">
        <lib-choice-card-group [value]="valueInput" [aria-label]="ariaLabel">
            <lib-choice-card value="savings">
                ${savingsArt}
                <span libChoiceCardTitle>Savings</span>
                <span libChoiceCardDescription>Set money aside for something.</span>
            </lib-choice-card>
            <lib-choice-card value="debt_payoff">
                ${debtArt}
                <span libChoiceCardTitle>Debt payoff</span>
                <span libChoiceCardDescription>Pay a card or loan down.</span>
            </lib-choice-card>
        </lib-choice-card-group>
    </div>
`;

/**
 * `lib-choice-card-group` is a single choice drawn as illustrated cards: a
 * radio group whose options need room to say what they mean.
 *
 * Every card wraps a native radio, so the browser supplies the radio-group
 * keyboard (one tab stop; arrow keys move and select, wrapping, RTL-aware;
 * disabled cards skipped) and the screen-reader announcement. Give the group
 * an `aria-label` or `aria-labelledby`.
 *
 * Selected is a filled check plus a 2px primary border, never colour alone.
 *
 * **Animated art.** The card sets `--lib-choice-card-play-state` to
 * `running` while it is hovered or has keyboard focus, `paused` otherwise. Animate the
 * art with `animation-play-state: var(--lib-choice-card-play-state, paused)`
 * and `animation-iteration-count: var(--ui-motion-loops)` so reduced motion
 * (the OS setting, `.ui-motion-reduced`, `data-ui-motion="reduced"`) stops
 * it, and draw each animation's first keyframe as the resting pose. Hover a
 * card, or Tab to the group, to play it.
 *
 * Tokens: `--lib-choice-card-min-width` (14rem; below two of these the cards
 * stack), `--lib-choice-card-gap`, `--lib-choice-card-padding`,
 * `--lib-choice-card-radius`, `--lib-choice-card-art-size` (3rem),
 * `--lib-choice-card-background`, `--lib-choice-card-selected-background`.
 */
const meta: Meta<LibChoiceCardGroupComponent> = {
    title: 'Base/Choice Card',
    component: LibChoiceCardGroupComponent,
    decorators: [moduleMetadata({ imports: [...LIB_CHOICE_CARD] })],
    tags: ['autodocs'],
    parameters: {
        // No baseline yet: baselines are cut in the VRT container
        // (scripts/vrt-in-container.sh), which this change was not made in.
        vrt: { disable: true },
    },
    argTypes: {
        valueInput: { control: 'text', description: 'Selected value (non-form usage)' },
        ariaLabel: { control: 'text', description: 'Accessible name for the radiogroup' },
    },
    args: { valueInput: 'savings', ariaLabel: 'Goal kind' },
    render: args => ({ props: args, template: kindCards('36rem') }),
};

export default meta;
type Story = StoryObj<LibChoiceCardGroupComponent>;

export const Default: Story = {};
export const SecondSelected: Story = { args: { valueInput: 'debt_payoff' } };

/** Text-only cards: no art, and a disabled option the arrow keys skip. */
export const TextOnlyWithDisabled: Story = {
    render: args => ({
        props: args,
        template: `
            <div style="max-width: 48rem;">
                <lib-choice-card-group [value]="valueInput" aria-label="Plan" style="--lib-choice-card-min-width: 12rem;">
                    <lib-choice-card value="free">
                        <span libChoiceCardTitle>Free</span>
                        <span libChoiceCardDescription>One linked account.</span>
                    </lib-choice-card>
                    <lib-choice-card value="plus">
                        <span libChoiceCardTitle>Plus</span>
                        <span libChoiceCardDescription>Unlimited accounts.</span>
                    </lib-choice-card>
                    <lib-choice-card value="family" disabled>
                        <span libChoiceCardTitle>Family</span>
                        <span libChoiceCardDescription>Coming soon.</span>
                    </lib-choice-card>
                </lib-choice-card-group>
            </div>
        `,
    }),
    args: { valueInput: 'plus' },
};

/** Narrower than two cards' minimum: they stack. */
export const Stacked: Story = {
    render: args => ({ props: args, template: kindCards('20rem') }),
};
