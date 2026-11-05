import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibCoachMarkComponent } from './lib-coach-mark.component';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';

interface CoachMarkArgs {
    label: string;
    nextLabel: string;
    skipLabel: string;
    closeLabel: string;
    spotlight: boolean;
    autoFocus: boolean;
}

/**
 * `lib-coach-mark` is one step of a first-run tour: a pulsing ring around a
 * target, optionally a spotlight dimming the rest of the page, and a callout
 * with the tip, Skip and an optional primary action. Non-modal — the target
 * stays clickable, Escape closes it from anywhere, and closing from inside
 * the callout hands focus to the target.
 */
const meta: Meta<CoachMarkArgs> = {
    title: 'Base/Coach Mark',
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibCoachMarkComponent, LibBtnDirective] })],
    // No baselines yet: they are cut in the VRT container
    // (scripts/vrt-in-container.sh), which this change was not made in — and
    // the ring pulses, so a frame would be noise until reduced motion is set.
    parameters: { vrt: { disable: true } },
    args: {
        label: 'Start here: add the account you spend from.',
        nextLabel: 'Got it',
        skipLabel: 'Skip',
        closeLabel: '',
        spotlight: false,
        autoFocus: true,
    },
    render: args => ({
        props: { ...args, open: true, lastClose: '' },
        template: `
            <div style="padding: 2rem 2rem 10rem; display: flex; gap: 1rem; align-items: center;">
                <button type="button" libBtn appearance="outlined">Import</button>
                <button #target type="button" libBtn="primary" appearance="filled" class="coach-target">
                    Add an account
                </button>
                <button type="button" libBtn appearance="outlined" (click)="open = true">
                    Show the tip again
                </button>
                <span aria-live="polite">{{ lastClose ? 'Closed: ' + lastClose : '' }}</span>
            </div>
            <lib-coach-mark
                [target]="target"
                [(open)]="open"
                [label]="label"
                [nextLabel]="nextLabel"
                [skipLabel]="skipLabel"
                [closeLabel]="closeLabel"
                [spotlight]="spotlight"
                [autoFocus]="autoFocus"
                (closed)="lastClose = $event">
                Your budget fills in from its transactions.
            </lib-coach-mark>
        `,
    }),
};

export default meta;
type Story = StoryObj<CoachMarkArgs>;

export const Default: Story = {};

/** Dims everything but the target; the page underneath still takes clicks. */
export const Spotlight: Story = {
    args: { spotlight: true },
};

/** Skip only — the target itself is the action. */
export const SkipOnly: Story = {
    args: { nextLabel: '' },
};

/**
 * A close button in the corner, and focus left where it was: the tip and its
 * body are announced, and Tab on the target enters the callout.
 */
export const CloseButtonNoFocus: Story = {
    args: { closeLabel: 'Close tip', skipLabel: 'Not now', autoFocus: false },
};

/**
 * Focus lands on the primary action; Shift+Tab goes to the target (the mark
 * stays); Escape closes it and focus is on the target.
 */
export const KeyboardPath: Story = {
    play: async ({ canvasElement }) => {
        const { expect, waitFor, userEvent } = await import('storybook/test');
        const target = canvasElement.querySelector<HTMLButtonElement>('.coach-target')!;
        const panel = () => document.querySelector<HTMLElement>('.lib-coach-mark__panel--open');

        await waitFor(() => expect(panel()).toBeTruthy(), { timeout: 3000 });
        await waitFor(
            () => expect(document.activeElement?.classList.contains('lib-coach-mark__next')).toBe(true),
            { timeout: 3000 },
        );

        await userEvent.tab({ shift: true }); // Got it → Skip
        await userEvent.tab({ shift: true }); // Skip → target
        await expect(document.activeElement).toBe(target);
        await expect(panel()).toBeTruthy();

        await userEvent.keyboard('{Escape}');
        await waitFor(() => expect(panel()).toBeFalsy(), { timeout: 3000 });
        await expect(document.activeElement).toBe(target);
    },
};
