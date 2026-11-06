import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibCoachMarkComponent } from './lib-coach-mark.component';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';

interface CoachMarkArgs {
    label: string;
    body: string;
    stepLabel: string;
    nextLabel: string;
    skipLabel: string;
    closeLabel: string;
    spotlight: boolean;
    autoFocus: boolean;
}

/**
 * `lib-coach-mark` is one step of a first-run tour: a pulsing ring around a
 * target, optionally a spotlight dimming the rest of the page, and a callout
 * with the tip, Skip, an optional primary action and an optional step label
 * ("1 of 3"). The callout sits below the target, else above, else beside it,
 * with an arrow pointing at the target. Non-modal — the target stays
 * clickable, Escape closes it from anywhere, and closing from inside the
 * callout hands focus to the target.
 */
const meta: Meta<CoachMarkArgs> = {
    title: 'Base/Coach Mark',
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibCoachMarkComponent, LibBtnDirective] })],
    // The ring pulses forever; the test runner renders these stories with
    // prefers-reduced-motion, which stops the loop on the static ring, so a
    // baseline is the resting frame and not wherever the pulse was.
    parameters: { vrt: { reducedMotion: true } },
    args: {
        label: 'Start here: add the account you spend from.',
        body: 'Your budget fills in from its transactions.',
        stepLabel: '',
        nextLabel: 'Got it',
        skipLabel: 'Skip',
        closeLabel: '',
        spotlight: false,
        autoFocus: true,
    },
    // `roomBelow`: the story root is what VRT crops to, so it must reach
    // past the bottom of the callout.
    render: (args, { parameters }) => ({
        props: { ...args, open: true, lastClose: '', roomBelow: parameters['roomBelow'] ?? '10rem' },
        template: `
            <div
                style="padding: 2rem; display: flex; gap: 1rem; align-items: center;"
                [style.padding-bottom]="roomBelow">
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
                [stepLabel]="stepLabel"
                [nextLabel]="nextLabel"
                [skipLabel]="skipLabel"
                [closeLabel]="closeLabel"
                [spotlight]="spotlight"
                [autoFocus]="autoFocus"
                (closed)="lastClose = $event">
                {{ body }}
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

/** One step of three: the step label sits at the start of the actions row. */
export const WithStepLabel: Story = {
    args: { stepLabel: '1 of 3', nextLabel: 'Next' },
};

/**
 * A long tip wraps at the callout's maximum width (it grows with the UI
 * scale and the user's font), and the arrow stays on the target's center.
 */
export const LongContent: Story = {
    args: {
        label: 'Start here: add the account you spend from, so every purchase lands in the right budget.',
        body:
            'Your budget fills in from its transactions. Connect a bank to import them every day, ' +
            'or add them by hand — you can switch at any time, and nothing you add by hand is ' +
            'overwritten by an import.',
        stepLabel: '1 of 3',
        nextLabel: 'Next',
    },
    parameters: { roomBelow: '20rem' },
};

/**
 * Right-to-left, with no room above or below the target (a rail the height of
 * the viewport): the callout goes beside it — after it in reading order,
 * which right-to-left is its left — with the gap and the arrow mirrored. The
 * mark takes its direction and language from the target, so a
 * `dir="rtl" lang="he"` subtree is enough.
 */
export const RTL: Story = {
    args: {
        label: 'התחילו כאן: הוסיפו את החשבון שממנו אתם מוציאים.',
        body: 'התקציב מתמלא מהתנועות שלו.',
        stepLabel: '2 מתוך 3',
        nextLabel: 'הבא',
        skipLabel: 'דלגו',
        closeLabel: 'סגירת הטיפ',
    },
    parameters: { layout: 'fullscreen' },
    render: args => ({
        props: { ...args, open: true },
        template: `
            <div dir="rtl" lang="he" style="display: flex; gap: 1.5rem; height: 100vh; box-sizing: border-box; padding: 1rem;">
                <nav
                    #target
                    aria-label="חשבונות"
                    tabindex="-1"
                    class="coach-target"
                    style="display: flex; flex-direction: column; gap: 0.5rem; padding: 0.5rem; border-radius: 12px; border: 1px solid var(--ui-outline-variant);">
                    <button type="button" libBtn appearance="outlined">עו״ש</button>
                    <button type="button" libBtn appearance="outlined">חיסכון</button>
                    <button type="button" libBtn="primary" appearance="filled">הוספת חשבון</button>
                </nav>
                <p style="margin: 0;">בחרו חשבון כדי לראות את התנועות שלו.</p>
            </div>
            <lib-coach-mark
                [target]="target"
                [(open)]="open"
                [label]="label"
                [stepLabel]="stepLabel"
                [nextLabel]="nextLabel"
                [skipLabel]="skipLabel"
                [closeLabel]="closeLabel"
                [spotlight]="spotlight"
                [autoFocus]="autoFocus">
                {{ body }}
            </lib-coach-mark>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, waitFor } = await import('storybook/test');
        const rail = canvasElement.querySelector<HTMLElement>('.coach-target')!;
        const panel = () => document.querySelector<HTMLElement>('.lib-coach-mark__panel--open');

        await waitFor(() => expect(panel()?.dataset['arrow']).toBe('right'), { timeout: 3000 });
        // Beside the rail on its left, clear of it, and pointing at it.
        const callout = panel()!.getBoundingClientRect();
        await expect(callout.right).toBeLessThan(rail.getBoundingClientRect().left);
        await expect(panel()!.closest('[dir]')?.getAttribute('dir')).toBe('rtl');
        await expect(panel()!.getAttribute('lang')).toBe('he');
    },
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
