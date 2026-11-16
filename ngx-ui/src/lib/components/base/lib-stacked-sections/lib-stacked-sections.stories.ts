import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import {
    LibStackedSectionDirective,
    LibStackedSectionHeaderDirective,
    LibStackedSectionsDirective,
} from './lib-stacked-sections.directive';

const HEADER_STYLE =
    'margin: 0; padding: 0.5rem 0.75rem; font: var(--ui-title-small, 600 0.875rem/1.4 inherit); ' +
    'border-block-end: 1px solid var(--ui-outline-variant);';
const ROW_STYLE =
    'padding: 0.5rem 0.75rem; border-block-end: 1px solid var(--ui-outline-variant); ' +
    'color: var(--ui-on-surface);';
const SECTION_STYLE = 'border: 1px solid var(--ui-outline-variant); border-radius: var(--radius-md);';
const STACK_STYLE = 'block-size: calc(100dvh - 2rem); gap: 0.75rem;';

const rows = (prefix: string, count: number): string =>
    Array.from({ length: count }, (_, i) => `<div class="row" style="${ROW_STYLE}">${prefix} ${i + 1}</div>`).join('');

const section = (name: string, body: string, style = '', attrs = ''): string => `
    <section libStackedSection class="section" style="${SECTION_STYLE} ${style}" ${attrs}>
        <h3 libStackedSectionHeader style="${HEADER_STYLE}">${name}</h3>
        ${body}
    </section>`;

/**
 * `libStackedSections` stacks scrollable sections vertically in a bounded box:
 * each section keeps room for at least one of its rows (its *floor*), and the
 * sections that no longer fit scroll inside themselves. It is the one answer to
 * "a list over a form in a dialog" and "a column of cards on a board": no
 * hand-built `min-height`, no `!important` against the dialog chrome.
 *
 * ```html
 * <div libStackedSections style="block-size: 24rem">
 *   <section libStackedSection style="--lib-section-min-rows: 2">
 *     <h3 libStackedSectionHeader>Pinned</h3>
 *     ...rows...
 *   </section>
 *   <section libStackedSection label="Open">...rows...</section>
 * </div>
 * ```
 *
 * The floor is `--lib-section-min-rows` (default 1) times the measured height
 * of the first row, plus the pinned header. `--lib-section-row-height` is the
 * fallback when nothing is measurable. Every section is a `role="region"` with
 * a required name (`label`, `labelledBy`, or a `[libStackedSectionHeader]`
 * child), and is a tab stop only while it overflows.
 *
 * These stories run at a short phone viewport (390 × 480) so the stack has
 * less room than its sections want.
 */
const meta: Meta = {
    title: 'Base/Stacked Sections',
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [
                LibStackedSectionsDirective,
                LibStackedSectionDirective,
                LibStackedSectionHeaderDirective,
            ],
        }),
    ],
    parameters: {
        viewport: {
            options: {
                phoneShort: {
                    name: 'Phone, short (390 × 480)',
                    styles: { width: '390px', height: '480px' },
                    type: 'mobile',
                },
            },
        },
        // The stack is viewport-relative; give the docs page a box of the same height.
        docs: { story: { inline: false, height: '480px' } },
    },
};

export default meta;
type Story = StoryObj;

/** Floor math a story can hold the browser to: header + rows × first-row height. */
const expectedFloor = (el: HTMLElement, minRows: number): number => {
    const header = el.querySelector<HTMLElement>('.lib-stacked-section__header');
    const row = el.querySelector<HTMLElement>('.row');
    return (header?.getBoundingClientRect().height ?? 0) + minRows * (row?.getBoundingClientRect().height ?? 0);
};

/**
 * A two-row summary that must stay whole (`--lib-section-min-rows: 2`) over a
 * long list. The stack has 448px; the list gives up the rest and scrolls, the
 * summary keeps both rows, and only the list is a tab stop.
 */
export const TwoSections: Story = {
    globals: { viewport: { value: 'phoneShort', isRotated: false } },
    render: () => ({
        template: `
            <div libStackedSections style="${STACK_STYLE}">
                ${section('Summary', rows('Total', 2), '--lib-section-min-rows: 2')}
                ${section('Activity', rows('Event', 24))}
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, waitFor } = await import('storybook/test');
        const [summary, activity] = Array.from(canvasElement.querySelectorAll<HTMLElement>('.section'));

        // The floor lands once ResizeObserver has reported the first row; until
        // then a section is briefly at no floor at all, so wait for both states.
        await waitFor(() => expect(activity.getAttribute('tabindex')).toBe('0'));
        await waitFor(() => expect(summary.hasAttribute('tabindex')).toBe(false));

        // Floors: the summary's two rows, the activity's one.
        await expect(parseFloat(getComputedStyle(summary).minHeight)).toBeCloseTo(expectedFloor(summary, 2), 0);
        await expect(parseFloat(getComputedStyle(activity).minHeight)).toBeCloseTo(expectedFloor(activity, 1), 0);

        // The summary fits whole; the activity list is what scrolls.
        await expect(summary.scrollHeight).toBeLessThanOrEqual(summary.clientHeight + 1);
        await expect(activity.scrollHeight).toBeGreaterThan(activity.clientHeight);
        await expect(activity.clientHeight).toBeGreaterThanOrEqual(expectedFloor(activity, 1) - 1);
    },
};

/**
 * Three sections. "Pinned" keeps its two rows; "Open" and "Recent" both
 * overflow and both scroll, each holding its one-row floor. "Archived" has no
 * rows at all (`rowSelector=".post"` matches nothing), so its floor comes from
 * the `--lib-section-row-height` override instead of a measurement, and holds
 * its empty-state line in view.
 */
export const ThreeSections: Story = {
    globals: { viewport: { value: 'phoneShort', isRotated: false } },
    render: () => ({
        template: `
            <div libStackedSections style="${STACK_STYLE}">
                ${section('Pinned', rows('Pinned', 2), '--lib-section-min-rows: 2')}
                ${section('Open', rows('Open', 18))}
                ${section('Recent', rows('Recent', 12))}
                ${section(
                    'Archived',
                    `<p class="empty" style="margin: 0; padding: 0.5rem 0.75rem; line-height: 1.5rem; color: var(--ui-on-surface-variant);">Nothing archived yet</p>`,
                    '--lib-section-min-rows: 2; --lib-section-row-height: 1.25rem;',
                    'rowSelector=".post"',
                )}
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, waitFor } = await import('storybook/test');
        const [pinned, open, recent, archived] = Array.from(
            canvasElement.querySelectorAll<HTMLElement>('.section'),
        );

        await waitFor(() => expect(open.getAttribute('tabindex')).toBe('0'));
        await waitFor(() => expect(recent.getAttribute('tabindex')).toBe('0'));
        await waitFor(() => expect(pinned.hasAttribute('tabindex')).toBe(false));
        await waitFor(() => expect(archived.hasAttribute('tabindex')).toBe(false));

        for (const [el, minRows] of [[pinned, 2], [open, 1], [recent, 1]] as const) {
            await expect(parseFloat(getComputedStyle(el).minHeight)).toBeCloseTo(expectedFloor(el, minRows), 0);
            await expect(el.clientHeight).toBeGreaterThanOrEqual(expectedFloor(el, minRows) - 1);
        }
        await expect(pinned.scrollHeight).toBeLessThanOrEqual(pinned.clientHeight + 1);

        // No measurable row: the override is the floor, header + 2 × 1.25rem.
        // The empty line is exactly that tall in every look (0.5rem padding
        // twice + a 1.5rem line), so it fits and is no tab stop; left to
        // the look's line height it fit material's with 0px to spare and
        // overflowed retro's 1.8 by 2px.
        const header = archived.querySelector<HTMLElement>('.lib-stacked-section__header')!;
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        await expect(parseFloat(getComputedStyle(archived).minHeight)).toBeCloseTo(
            header.getBoundingClientRect().height + 2 * 1.25 * rem,
            0,
        );
        await expect(archived.style.getPropertyValue('--lib-section-measured-row-height')).toBe('');
    },
};

/**
 * Keyboard reach (WCAG 2.1.1): Tab lands on the overflowing section, which
 * then scrolls with the browser's own keys; the section that fits is not a
 * tab stop, so there is nothing to tab through that does nothing.
 */
export const KeyboardReach: Story = {
    globals: { viewport: { value: 'phoneShort', isRotated: false } },
    render: () => ({
        template: `
            <div libStackedSections style="${STACK_STYLE}">
                ${section('Summary', rows('Total', 2), '--lib-section-min-rows: 2')}
                ${section('Activity', rows('Event', 30))}
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, userEvent, waitFor } = await import('storybook/test');
        const [summary, activity] = Array.from(canvasElement.querySelectorAll<HTMLElement>('.section'));
        const doc = canvasElement.ownerDocument;

        await waitFor(() => expect(activity.getAttribute('tabindex')).toBe('0'));
        await waitFor(() => expect(summary.hasAttribute('tabindex')).toBe(false));

        await userEvent.tab();
        await expect(doc.activeElement).toBe(activity);

        // Nothing after it is a section either: the fitting one is skipped both ways.
        await userEvent.tab();
        await expect(doc.activeElement).not.toBe(summary);
        await userEvent.tab({ shift: true });
        await expect(doc.activeElement).toBe(activity);
        await userEvent.tab({ shift: true });
        await expect(doc.activeElement).not.toBe(summary);

        // Rest with the overflowing region focused, ring visible.
        activity.focus();
        await expect(doc.activeElement).toBe(activity);
    },
};
