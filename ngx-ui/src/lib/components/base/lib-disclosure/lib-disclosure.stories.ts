import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibDisclosureDirective } from './lib-disclosure.directive';

/**
 * `libDisclosure` adds animation and consistent chrome (marker, focus ring,
 * hit area) to a **native** `<details>`/`<summary>` — it wraps nothing and adds
 * no DOM. The platform keeps what it already does well: keyboard operation,
 * screen-reader announcement, find-in-page auto-expansion, and the open state
 * itself via the `open` attribute.
 *
 * ```html
 * <details libDisclosure>
 *   <summary>What is a lease?</summary>
 *   <p>...</p>
 * </details>
 * ```
 *
 * Open/close animates with the `--ui-motion-*` tokens: pure CSS via
 * `::details-content` where supported, `LibMotionService.animate()` elsewhere.
 * Because the durations are tokens, reduced motion needs nothing from the
 * consumer — the OS setting, `.ui-motion-reduced`, and
 * `data-ui-motion="reduced"` all resolve them to 1ms.
 *
 * For a heavier, structured panel (toolbar header, projected title, `[(expanded)]`),
 * use `lib-expansion-panel`; this is the lighter primitive for FAQ-style content.
 */
const meta: Meta = {
    title: 'Base/Disclosure',
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibDisclosureDirective] })],
    render: () => ({
        template: `
            <details libDisclosure style="max-width: 480px;">
                <summary>What is a lease?</summary>
                <p style="margin: 0.5rem 0.75rem 0.75rem; color: var(--ui-on-surface-variant);">
                    A lease is the fleet's mutual-exclusion primitive: a capability run
                    holds it for the duration of the job, and a second run that needs
                    the same lease queues instead of racing.
                </p>
            </details>
        `,
    }),
};

export default meta;
type Story = StoryObj;

export const Default: Story = {};

/** The native `open` attribute works untouched — there is no `[open]` input to fight it. */
export const OpenByDefault: Story = {
    render: () => ({
        template: `
            <details libDisclosure open style="max-width: 480px;">
                <summary>Why is this open?</summary>
                <p style="margin: 0.5rem 0.75rem 0.75rem; color: var(--ui-on-surface-variant);">
                    Because the markup says <code>open</code>. The directive reads and
                    animates the native state; it never owns it.
                </p>
            </details>
        `,
    }),
};

/** Long content: the page scrolls; opening and closing still animate cleanly. */
export const LongContent: Story = {
    render: () => ({
        template: `
            <details libDisclosure open style="max-width: 480px;">
                <summary>Release notes</summary>
                <div style="margin: 0.5rem 0.75rem 0.75rem; color: var(--ui-on-surface-variant);">
                    ${Array.from({ length: 12 })
                        .map(
                            (_, i) => `
                    <p>
                        Entry ${i + 1}: enough prose that the expanded content is taller
                        than the viewport, so the story demonstrates that closing a long
                        disclosure never cuts the content off mid-animation and always
                        leaves the summary reachable at the top.
                    </p>`,
                        )
                        .join('')}
                </div>
            </details>
        `,
    }),
};

/**
 * Inside `data-ui-motion="reduced"` every motion duration resolves to 1ms, so
 * toggling is visually instant — with no `prefers-reduced-motion` query in the
 * directive. This is the subtree-level opt-out from `styles/_motion.scss`.
 */
export const ReducedMotionSubtree: Story = {
    render: () => ({
        template: `
            <div data-ui-motion="reduced">
                <details libDisclosure style="max-width: 480px;">
                    <summary>Toggles instantly</summary>
                    <p style="margin: 0.5rem 0.75rem 0.75rem; color: var(--ui-on-surface-variant);">
                        Same directive, same markup — the motion tokens resolve to 1ms
                        inside this subtree.
                    </p>
                </details>
            </div>
        `,
    }),
};

/**
 * Keyboard operation is the native element's: Enter and Space on the summary
 * toggle the disclosure, and focus stays on the summary throughout — including
 * across the close animation.
 */
export const KeyboardOperation: Story = {
    parameters: { playGate: true },
    play: async ({ canvasElement }) => {
        const { expect, waitFor } = await import('storybook/test');
        const details = canvasElement.querySelector<HTMLDetailsElement>('details')!;
        const summary = canvasElement.querySelector<HTMLElement>('summary')!;
        const view = summary.ownerDocument.defaultView as Window & {
            __ngxUiDisclosureActivate?: (activation: 'Enter' | 'Space' | 'pointer') => Promise<void>;
        };

        // userEvent dispatches untrusted keyboard events and does not emulate
        // summary's default activation. The browser harness supplies real input;
        // never repair the test by adding keydown toggles to the directive.
        const activate = view.__ngxUiDisclosureActivate;
        if (!activate) {
            throw new Error('KeyboardOperation requires prepareDisclosureKeyboard in the browser runner');
        }

        let clicks = 0;
        let trusted = true;
        const onClick = (event: MouseEvent) => {
            clicks++;
            trusted &&= event.isTrusted;
        };
        summary.addEventListener('click', onClick);
        try {
            summary.focus();
            await expect(summary.ownerDocument.activeElement).toBe(summary);
            await expect(details.open).toBe(false);

            const toggle = async (activation: 'Enter' | 'Space' | 'pointer', open: boolean) => {
                const before = clicks;
                await activate(activation);
                // The JS fallback retains open=true until closing finishes.
                await waitFor(() => expect(details.open).toBe(open));
                // Also finish CSS/WAAPI motion before the next activation, so
                // re-toggle cancellation cannot mask a duplicate toggle.
                await Promise.all(details.getAnimations({ subtree: true }).map(a => a.finished));
                await expect(details.open).toBe(open);
                await expect(clicks).toBe(before + 1);
                await expect(trusted).toBe(true);
                await expect(summary.ownerDocument.activeElement).toBe(summary);
            };

            // Pointer activation also comes from the browser, and toggles once.
            await toggle('pointer', true);
            await toggle('pointer', false);
            await toggle('Enter', true);
            await toggle('Space', false);
        } finally {
            summary.removeEventListener('click', onClick);
        }
    },
};
