import type { Meta, StoryObj } from '@storybook/angular';

const DURATIONS = [
    ['instant', 'State layers, hover, focus rings — feedback that must feel immediate.'],
    ['quick', 'Small in-place changes: a chip, a checkbox, an icon swap.'],
    ['base', 'The default. Panels, expansion, list enter/exit, tab underlines.'],
    ['slow', 'Large surfaces that displace other content: dialogs, sheets, drawers.'],
    ['deliberate', 'Whole-view changes. Never on something the user is waiting for.'],
] as const;

const EASINGS = [
    ['standard', 'Starts and ends on screen — position, size, colour.'],
    ['enter', 'Entrances. Fast out of the gate, settles gently.'],
    ['exit', 'Exits. Starts gently, leaves quickly.'],
    ['emphasis', 'The one moment on a screen that should feel deliberate.'],
    ['spring', 'Overshoot, for a confirmation or a value landing.'],
] as const;

const row = (name: string, note: string, extra: string) => `
    <div style="display: grid; grid-template-columns: 8.5rem 1fr; gap: 1rem 1.25rem; align-items: center; padding: 0.75rem 0; border-bottom: 1px solid var(--ui-outline-variant);">
        <code style="font: var(--ui-label-medium); color: var(--ui-on-surface-variant);">${name}</code>
        <div>
            <div style="font: var(--ui-body-small); color: var(--ui-on-surface-variant); margin-bottom: 0.4rem;">${note}</div>
            ${extra}
        </div>
    </div>`;

/**
 * Durations and easings live in `styles/_motion.scss` and are emitted by
 * `tokens.tokens()`, so every look has them.
 *
 * ## Using them
 *
 * ```scss
 * .panel { transition: opacity var(--ui-motion-enter), transform var(--ui-motion-enter); }
 * .chip  { transition: background-color var(--ui-motion-state); }
 * ```
 *
 * The composed shorthands (`--ui-motion-state`, `--ui-motion-enter`,
 * `--ui-motion-exit`, `--ui-motion-move`) pair a duration with the easing that
 * belongs to it. Reach for the parts only when you need something the pairs
 * do not cover.
 *
 * ## Turning motion off
 *
 * Durations are tokens, so switching motion off is redefining those tokens at
 * whatever scope you want — **do not write a `prefers-reduced-motion` block in
 * a component.**
 *
 * | Scope | How |
 * |---|---|
 * | The user's OS setting | Handled globally. Nothing to do. |
 * | A whole app | `.ui-motion-reduced` on `<html>`, or `LibMotionService.disabled.set(true)` |
 * | One component or subtree | `.ui-motion-reduced` or `data-ui-motion="reduced"` on its host |
 * | A selector of your own | `@include ui.motion-reduced();` |
 * | JS animation (Web Animations API) | `inject(LibMotionService).animate(...)` |
 *
 * Reduced motion resolves every duration to **1ms, not 0** — a zero-length
 * transition fires no `transitionend`, so code awaiting one would hang for
 * exactly the users who asked for less motion.
 */
const meta: Meta = {
    title: 'Foundations/Motion',
    tags: ['autodocs'],
    parameters: {
        // The specimens animate on hover by design; a pixel diff of a moving
        // element is noise.
        vrt: { disable: true },
    },
};

export default meta;
type Story = StoryObj;

const swatch = (style: string) => `
    <div style="height: 2rem; background: var(--ui-surface-container-high); border-radius: var(--radius-sm); overflow: hidden;">
        <div style="height: 100%; width: 18%; background: var(--ui-primary); border-radius: var(--radius-sm); ${style}"></div>
    </div>`;

export const Durations: Story = {
    render: () => ({
        template: `
            <section aria-label="Duration tokens" style="max-width: 46rem;">
                <p style="font: var(--ui-body-medium); color: var(--ui-on-surface-variant);">
                    Hover a track to play its duration. All five use the standard easing so
                    only the timing differs.
                </p>
                ${DURATIONS.map(([name, note]) =>
                    row(
                        `--ui-motion-duration-${name}`,
                        note,
                        `<div class="dur-${name}" style="cursor: pointer;">${swatch(
                            `transition: width var(--ui-motion-duration-${name}) var(--ui-motion-ease-standard);`,
                        )}</div>`,
                    ),
                ).join('')}
                <style>
                    [class^="dur-"]:hover > div > div { width: 100%; }
                </style>
            </section>
        `,
    }),
};

export const Easings: Story = {
    render: () => ({
        template: `
            <section aria-label="Easing tokens" style="max-width: 46rem;">
                <p style="font: var(--ui-body-medium); color: var(--ui-on-surface-variant);">
                    Hover a track to play its curve. All five run at
                    <code>--ui-motion-duration-slow</code> so only the shape differs.
                </p>
                ${EASINGS.map(([name, note]) =>
                    row(
                        `--ui-motion-ease-${name}`,
                        note,
                        `<div class="ease-${name}" style="cursor: pointer;">${swatch(
                            `transition: width var(--ui-motion-duration-slow) var(--ui-motion-ease-${name});`,
                        )}</div>`,
                    ),
                ).join('')}
                <style>
                    [class^="ease-"]:hover > div > div { width: 100%; }
                </style>
            </section>
        `,
    }),
};

/**
 * The same specimens inside `data-ui-motion="reduced"`. Every duration resolves
 * to 1ms — the bars still reach their final state, they just get there at once.
 * This is what a subtree-level opt-out looks like.
 */
export const ReducedSubtree: Story = {
    render: () => ({
        template: `
            <section data-ui-motion="reduced" aria-label="Reduced motion specimens" style="max-width: 46rem;">
                ${DURATIONS.map(([name]) =>
                    row(
                        `--ui-motion-duration-${name}`,
                        'Resolves to 1ms inside this subtree.',
                        `<div class="red-${name}" style="cursor: pointer;">${swatch(
                            `transition: width var(--ui-motion-duration-${name}) var(--ui-motion-ease-standard);`,
                        )}</div>`,
                    ),
                ).join('')}
                <style>
                    [class^="red-"]:hover > div > div { width: 100%; }
                </style>
            </section>
        `,
    }),
};
