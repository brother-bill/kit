import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGridCalendarComponent } from './lib-grid-calendar.component';
import type { CalendarDayData } from './lib-grid-calendar.types';

/**
 * Infinitely scrollable accessible calendar grid. The story feeds a small map of
 * aggregated day data (inflow / outflow / count) keyed by `YYYY-MM-DD` and lets
 * the component virtual-scroll around the current month.
 */
function buildDayData(): Map<string, CalendarDayData> {
    const map = new Map<string, CalendarDayData>();
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const seed: [string, CalendarDayData][] = [
        [`${y}-${m}-03`, { inflow: -1200, outflow: 0, count: 1 }],
        [`${y}-${m}-08`, { inflow: 0, outflow: 84.5, count: 3 }],
        [`${y}-${m}-12`, { inflow: -250, outflow: 42, count: 2 }],
        [`${y}-${m}-19`, { inflow: 0, outflow: 320, count: 5 }],
        [`${y}-${m}-25`, { inflow: -3000, outflow: 0, count: 1 }],
    ];
    for (const [key, data] of seed) map.set(key, data);
    return map;
}

const meta: Meta<LibGridCalendarComponent> = {
    title: 'Base/Grid Calendar',
    component: LibGridCalendarComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibGridCalendarComponent] })],
    // The component derives "today" internally (highlight + scroll anchor), so
    // pixels change every day — no stable baseline is possible without faking
    // the clock. Axe, theme-matrix, and hover-contrast checks still run.
    parameters: { vrt: { disable: true } },
    argTypes: {
        selectionMode: {
            control: 'inline-radio',
            options: ['none', 'single', 'multi'],
        },
        currencyCode: { control: 'text' },
        ariaLabel: { control: 'text' },
        showInflow: { control: 'boolean' },
        showOutflow: { control: 'boolean' },
    },
    args: {
        dayData: buildDayData(),
        selectionMode: 'single',
        currencyCode: 'USD',
        ariaLabel: 'Transaction calendar',
        showInflow: true,
        showOutflow: true,
    },
    render: (args) => ({
        props: args,
        template: `
            <div style="width: 560px; height: 460px;">
                <lib-grid-calendar
                    [dayData]="dayData"
                    [selectionMode]="selectionMode"
                    [currencyCode]="currencyCode"
                    [ariaLabel]="ariaLabel"
                    [showInflow]="showInflow"
                    [showOutflow]="showOutflow" />
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibGridCalendarComponent>;

export const Default: Story = {};
export const MultiSelect: Story = { args: { selectionMode: 'multi' } };

/**
 * The transactions view's configuration: multi-select with checkboxes, one
 * buffer month, and the whole month fitted to a block the height of the
 * container — 420px here, which puts a six-week month on 62px rows and so
 * exercises the compact one-line amounts.
 */
export const FitMonth: Story = {
    args: { selectionMode: 'multi', bufferMonths: 1, fitMonth: true },
    render: (args) => ({
        props: args,
        template: `
            <div style="width: 560px; height: 420px;">
                <lib-grid-calendar
                    [dayData]="dayData"
                    [selectionMode]="selectionMode"
                    [bufferMonths]="bufferMonths"
                    [fitMonth]="fitMonth"
                    style="display: block; height: 100%;" />
            </div>
        `,
    }),
};

/**
 * Denser data for the readable-floor stories: single-kind and both-kind days
 * across the month, so every fit rung (two lines, ± net, dot) has cells to
 * render.
 */
function buildDenseDayData(): Map<string, CalendarDayData> {
    const map = new Map<string, CalendarDayData>();
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const seed: [number, CalendarDayData][] = [
        [1, { inflow: 3250, outflow: 0, count: 1 }],
        [3, { inflow: 0, outflow: 84.5, count: 3 }],
        [5, { inflow: 120, outflow: 260, count: 4 }],
        [8, { inflow: 2450, outflow: 87, count: 5 }],
        [11, { inflow: 0, outflow: 1320, count: 2 }],
        [14, { inflow: 75, outflow: 75, count: 2 }],
        [17, { inflow: 0, outflow: 42, count: 1 }],
        [19, { inflow: 640, outflow: 310, count: 6 }],
        [22, { inflow: 0, outflow: 19.99, count: 1 }],
        [25, { inflow: 3000, outflow: 0, count: 1 }],
        [28, { inflow: 18, outflow: 240, count: 3 }],
    ];
    for (const [day, data] of seed) map.set(`${y}-${m}-${String(day).padStart(2, '0')}`, data);
    return map;
}

/**
 * Shared play assertion for the readable floor: waits for the fitted
 * calendar to finish its initial scroll, then requires every rendered
 * `.day-data` amount to compute to at least `minFontPx`. The floor media
 * query is `(min-width: 64rem)` = 1024px, which the test-runner's 1280px
 * page satisfies — these stories assert the desktop floor, not the narrow
 * (label-small) one.
 */
async function expectAmountsAtLeast(canvasElement: HTMLElement, minFontPx: number): Promise<void> {
    const { expect, waitFor } = await import('storybook/test');
    await waitFor(async () => {
        await expect(
            canvasElement.querySelector('.lib-grid-calendar-scroll-container.is-ready'),
        ).toBeTruthy();
    });
    await waitFor(async () => {
        const amounts = Array.from(canvasElement.querySelectorAll<HTMLElement>('.day-data'));
        await expect(amounts.length).toBeGreaterThan(0);
        for (const el of amounts) {
            await expect(parseFloat(getComputedStyle(el).fontSize)).toBeGreaterThanOrEqual(
                minFontPx,
            );
        }
    });
}

/**
 * fitMonth on a 2560×1440 monitor: the calendar's realistic share of the
 * viewport once browser chrome (~110px) and the transactions page's bands
 * and fixed chrome (~30.5rem, see tt-budget's band-budget.ts) are spent —
 * about 840px. Six-week months get ~129px rows, so the amounts sit at their
 * 1rem cap; the play function holds them to the 0.875rem floor regardless.
 */
export const FitMonthAt1440p: Story = {
    args: { selectionMode: 'multi', bufferMonths: 1, fitMonth: true },
    render: (args) => ({
        props: { ...args, dayData: buildDenseDayData() },
        template: `
            <div style="width: 1200px; height: 840px;">
                <lib-grid-calendar
                    [dayData]="dayData"
                    [selectionMode]="selectionMode"
                    [bufferMonths]="bufferMonths"
                    [fitMonth]="fitMonth"
                    style="display: block; height: 100%;" />
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        await expectAmountsAtLeast(canvasElement, 14);
    },
};

/**
 * fitMonth at 1920×1080: the same arithmetic leaves the calendar ~480px,
 * which is ~69px rows for a six-week month — under the two-line threshold,
 * so cells collapse to the one-line ± net, and 69px × 0.2 is under the
 * floor, so this story is the one where the clamp's floor actually engages.
 * The play function asserts nothing renders below 14px.
 */
export const FitMonthAt1080p: Story = {
    args: { selectionMode: 'multi', bufferMonths: 1, fitMonth: true },
    render: (args) => ({
        props: { ...args, dayData: buildDenseDayData() },
        template: `
            <div style="width: 1100px; height: 480px;">
                <lib-grid-calendar
                    [dayData]="dayData"
                    [selectionMode]="selectionMode"
                    [bufferMonths]="bufferMonths"
                    [fitMonth]="fitMonth"
                    style="display: block; height: 100%;" />
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        await expectAmountsAtLeast(canvasElement, 14);
    },
};

/**
 * fitMonth at 1366×768: the height budget leaves the calendar ~260px, under
 * what six rows need at the readable floor — the scroll-over-shrink case.
 * The block keeps its floored row height, outgrows the viewport, and the
 * month scrolls a little; the amounts still never drop below the floor.
 */
export const FitMonthAt768: Story = {
    args: { selectionMode: 'multi', bufferMonths: 1, fitMonth: true },
    render: (args) => ({
        props: { ...args, dayData: buildDenseDayData() },
        template: `
            <div style="width: 900px; height: 260px;">
                <lib-grid-calendar
                    [dayData]="dayData"
                    [selectionMode]="selectionMode"
                    [bufferMonths]="bufferMonths"
                    [fitMonth]="fitMonth"
                    style="display: block; height: 100%;" />
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        await expectAmountsAtLeast(canvasElement, 14);
        const { expect } = await import('storybook/test');
        const viewport = canvasElement.querySelector<HTMLElement>(
            '.lib-grid-calendar-scroll-container',
        );
        const block = canvasElement.querySelector<HTMLElement>('.month-block');
        await expect(viewport).toBeTruthy();
        await expect(block).toBeTruthy();
        // The readable floor made the month taller than its viewport: the
        // calendar scrolls a little instead of shrinking the text.
        await expect(block!.getBoundingClientRect().height).toBeGreaterThan(
            viewport!.clientHeight + 2,
        );
    },
};
