import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGridCalendarComponent } from './lib-grid-calendar.component';
import type { CalendarDayData } from './lib-grid-calendar.types';

/**
 * Infinitely scrollable accessible calendar grid. The story feeds a small map of
 * aggregated day data (inflow / outflow / count) keyed by `YYYY-MM-DD` and lets
 * the component virtual-scroll through fixed five- and six-week months.
 */
function buildDayData(): Map<string, CalendarDayData> {
    const map = new Map<string, CalendarDayData>();
    const now = new Date(2026, 7, 1);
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
    parameters: {
        vrt: { disable: true },
        playGate: true,
        viewport: {
            options: {
                desktop1440: {
                    name: '2560 × 1440',
                    styles: { width: '2560px', height: '1440px' },
                    type: 'desktop',
                },
                desktop1080: {
                    name: '1920 × 1080',
                    styles: { width: '1920px', height: '1080px' },
                    type: 'desktop',
                },
                desktop768: {
                    name: '1366 × 768',
                    styles: { width: '1366px', height: '768px' },
                    type: 'desktop',
                },
                laptop700: {
                    name: '1440 × 700',
                    styles: { width: '1440px', height: '700px' },
                    type: 'desktop',
                },
                phone390: {
                    name: '390 × 844',
                    styles: { width: '390px', height: '844px' },
                    type: 'mobile',
                },
            },
        },
    },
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
        dateRangeStart: new Date(2026, 7, 1),
        dateRangeEnd: new Date(2026, 8, 30),
        selectionMode: 'single',
        currencyCode: 'USD',
        ariaLabel: 'Transaction calendar',
        showInflow: true,
        showOutflow: true,
    },
    render: args => ({
        props: args,
        template: `
            <div style="width: 560px; height: 460px;">
                <lib-grid-calendar
                    [dayData]="dayData"
                    [dateRangeStart]="dateRangeStart"
                    [dateRangeEnd]="dateRangeEnd"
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
export const MultiSelect: Story = {
    args: { selectionMode: 'multi', indeterminateKeys: new Set(['2026-08-12']) },
    render: args => ({
        props: { ...args, changes: [] as Set<string>[] },
        template: `
            <div style="width: 560px; height: 460px;">
                <lib-grid-calendar
                    [dayData]="dayData" [dateRangeStart]="dateRangeStart" [dateRangeEnd]="dateRangeEnd"
                    [selectionMode]="selectionMode" [indeterminateKeys]="indeterminateKeys"
                    (selectionChange)="changes.push($event)" />
                <output data-selection-count>{{ changes.length }}</output>
            </div>`,
    }),
    play: async ({ canvasElement }) => {
        const { expect, userEvent, waitFor } = await import('storybook/test');
        await waitFor(() => expect(canvasElement.querySelector('.is-ready')).toBeTruthy());
        const button = canvasElement.querySelector<HTMLButtonElement>(
            '[data-date-key="2026-08-12"]',
        )!;
        await expect(button).toBeTruthy();
        await expect(
            button.querySelector('input, button, select, textarea, [tabindex]'),
        ).toBeNull();
        await expect(button.querySelector('.day-checkbox-dash')).toBeTruthy();
        await userEvent.click(button.querySelector('.day-checkbox')!);
        await waitFor(() => expect(canvasElement.querySelector('output')).toHaveTextContent('1'));
        await expect(button).toHaveAttribute('aria-pressed', 'true');
        await userEvent.keyboard('{Enter}');
        await waitFor(() => expect(canvasElement.querySelector('output')).toHaveTextContent('2'));
        await userEvent.keyboard(' ');
        await waitFor(() => expect(canvasElement.querySelector('output')).toHaveTextContent('3'));
    },
};

/**
 * Fit-mode fixture: the month range the fit stories pin — August 2026 (six
 * weeks) and September 2026 (five), one buffer month either side — so every
 * story has a six-week month to prove the sixth row on, and a five-week one
 * after it for the change of block height.
 */
const FIT_ARGS = {
    selectionMode: 'multi' as const,
    bufferMonths: 1,
    fitMonth: true,
    dateRangeStart: new Date(2026, 7, 1),
    dateRangeEnd: new Date(2026, 8, 30),
};

const FIT_TEMPLATE = `
            <lib-grid-calendar
                [dayData]="dayData"
                [dateRangeStart]="dateRangeStart"
                [dateRangeEnd]="dateRangeEnd"
                [selectionMode]="selectionMode"
                [selectedKeys]="selectedKeys"
                [bufferMonths]="bufferMonths"
                [fitMonth]="fitMonth"
                style="display: block; height: 100%;" />`;

/**
 * Denser data for the fit stories: single-kind and both-kind days across
 * August (six weeks) and September (five weeks) 2026, so every fit rung (two
 * lines, ± net, dot) has cells to render.
 */
function buildDenseDayData(): Map<string, CalendarDayData> {
    const map = new Map<string, CalendarDayData>();
    const now = new Date(2026, 7, 1);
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
        [30, { inflow: 0, outflow: 56, count: 1 }],
    ];
    for (const month of [m, '09']) {
        for (const [day, data] of seed)
            map.set(`${y}-${month}-${String(day).padStart(2, '0')}`, data);
    }
    return map;
}

/**
 * Two selected days in the fixture month — a both-kinds day and an
 * outflow-only one — so the stories show the selected cells' container
 * chips (the finance inks fail on the selected fill in high contrast).
 */
function buildSelectedKeys(): Set<string> {
    const now = new Date(2026, 7, 1);
    const prefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return new Set([`${prefix}-08`, `${prefix}-11`]);
}

/** The fit-mode rung thresholds, in rem — the component's FIT_*_ROW_REM. */
const FIT_ROOMY_REM = 6;
const FIT_COMPACT_REM = 5;
const FIT_TINY_REM = 3;

/**
 * The proof for fit mode, shared by every fit story (VRT is off for this
 * component — the "today" highlight changes the pixels daily — so the play
 * functions are it). Waits for the fitted calendar to finish its initial
 * scroll, then, for the six-week August block (and September's five-week one
 * when it is rendered):
 *
 * - the cell is the width formula — a seventh of the viewport's content
 *   width less the wrapper's 1.5rem of padding, floored;
 * - every `.day-button` is square, to the pixel;
 * - every week row's bottom edge sits inside its month block (the sixth
 *   included), and the block's bottom is inside the viewport's scroll range,
 *   so it can be reached;
 * - the compact / tiny / roomy rung the cells render in is the one the cell
 *   size earns.
 *
 * `viewportWidth` is the pinned story viewport to wait for (null for a story
 * on the runner's default). Returns the cell size, for the story's own
 * assertions.
 */
async function expectSquareFit(
    canvasElement: HTMLElement,
    viewportWidth: number | null,
): Promise<number> {
    const { expect, waitFor } = await import('storybook/test');
    if (viewportWidth !== null) await waitFor(() => expect(window.innerWidth).toBe(viewportWidth));
    await waitFor(async () => {
        await expect(
            canvasElement.querySelector('.lib-grid-calendar-scroll-container.is-ready'),
        ).toBeTruthy();
    });
    const viewport = canvasElement.querySelector<HTMLElement>('.lib-grid-calendar-scroll-container')!;
    const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize);
    let cell = 0;
    await waitFor(async () => {
        const august = canvasElement.querySelector<HTMLElement>('[data-month-key="2026-08"]');
        await expect(august).toBeTruthy();
        const september = canvasElement.querySelector<HTMLElement>('[data-month-key="2026-09"]');
        const blocks = [august!, ...(september ? [september] : [])];
        const column = (viewport.clientWidth - 1.5 * rootPx) / 7;
        cell = Math.floor(column);
        await expect(cell).toBeGreaterThan(0);
        const viewportRect = viewport.getBoundingClientRect();
        for (const [index, block] of blocks.entries()) {
            const rows = Array.from(block.querySelectorAll<HTMLElement>('tr'));
            await expect(rows.length).toBe(index === 0 ? 6 : 5);
            await expect(parseFloat(block.style.getPropertyValue('--calendar-fit-row-height'))).toBe(cell);
            const blockRect = block.getBoundingClientRect();
            // Header + weeks × cell, and nothing clipped: the last row ends
            // inside the block.
            for (const row of rows) {
                await expect(row.getBoundingClientRect().height).toBeCloseTo(cell, 0);
                await expect(row.getBoundingClientRect().bottom).toBeLessThanOrEqual(blockRect.bottom + 0.5);
            }
            await expect(rows[rows.length - 1].getBoundingClientRect().bottom).toBeGreaterThan(
                blockRect.bottom - cell,
            );
            // Reachable: the block's bottom is within the scrollable content.
            const bottomInContent = blockRect.bottom - viewportRect.top + viewport.scrollTop;
            await expect(bottomInContent).toBeLessThanOrEqual(viewport.scrollHeight + 0.5);
            // Square days, up to the row height's floor: a day is its
            // column's width wide and the floored cell tall, so it is wider
            // by the fraction the floor dropped (0.96px at a 17.5px root).
            const buttons = Array.from(block.querySelectorAll<HTMLElement>('.day-button'));
            await expect(buttons.length).toBeGreaterThan(27);
            for (const button of buttons) {
                const rect = button.getBoundingClientRect();
                await expect(rect.width - rect.height).toBeCloseTo(column - cell, 0);
                await expect(rect.height).toBeCloseTo(cell - 2, 0);
            }
            // The rung follows the cell.
            const roomy = cell >= FIT_ROOMY_REM * rootPx;
            const compact = cell < FIT_COMPACT_REM * rootPx;
            const tiny = cell < FIT_TINY_REM * rootPx;
            await expect(block.classList.contains('month-block--roomy')).toBe(roomy);
            const withData = Array.from(block.querySelectorAll<HTMLElement>('.day-has-data .day-button'));
            if (index === 0) await expect(withData.length).toBeGreaterThan(0);
            for (const button of withData) {
                await expect(!!button.querySelector('.day-dot')).toBe(tiny);
                await expect(!!button.querySelector('.day-data')).toBe(!tiny);
                await expect(!!button.querySelector('.day-data--single')).toBe(compact && !tiny);
            }
        }
    });
    return cell;
}

/**
 * The amounts' floor, for the stories whose cells earn a size on the ladder:
 * every rendered `.day-data` computes to at least `minFontPx`.
 */
async function expectAmountsAtLeast(canvasElement: HTMLElement, minFontPx: number): Promise<void> {
    const { expect, waitFor } = await import('storybook/test');
    await waitFor(async () => {
        const amounts = Array.from(canvasElement.querySelectorAll<HTMLElement>('.day-data'));
        await expect(amounts.length).toBeGreaterThan(0);
        for (const el of amounts) {
            await expect(parseFloat(getComputedStyle(el).fontSize)).toBeGreaterThanOrEqual(minFontPx);
        }
    });
}

/**
 * The transactions view's configuration: multi-select with checkboxes, one
 * buffer month, fit mode. In a 560px-wide container the days are 75px
 * squares — the compact rung, one ± net line per day — and a six-week month
 * is taller than its 420px container, so the month scrolls rather than
 * squeezing its rows.
 */
export const FitMonth: Story = {
    args: FIT_ARGS,
    render: args => ({
        props: { ...args, selectedKeys: new Set<string>() },
        template: `<div style="width: 560px; height: 420px;">${FIT_TEMPLATE}</div>`,
    }),
    play: async ({ canvasElement }) => {
        await expectSquareFit(canvasElement, null);
    },
};

/**
 * fitMonth on a 2560×1440 monitor: the calendar's realistic share of the
 * viewport once browser chrome (~110px) and the transactions page's bands and
 * fixed chrome are spent — 1200px wide, about 840px tall. The width makes
 * 166px squares: past the 6rem roomy rung, so two amount lines at the
 * title-large ceiling (22px), which the play function holds them to. The
 * six-week block (header + 6 × 166) outgrows the viewport and scrolls.
 */
export const FitMonthAt1440p: Story = {
    parameters: { rootFontSize: '16px' },
    globals: { viewport: { value: 'desktop1440', isRotated: false } },
    args: FIT_ARGS,
    render: args => ({
        props: { ...args, dayData: buildDenseDayData(), selectedKeys: new Set<string>() },
        template: `<div style="width: 1200px; height: 840px;">${FIT_TEMPLATE}</div>`,
    }),
    play: async ({ canvasElement }) => {
        await expectSquareFit(canvasElement, 2560);
        await expectAmountsAtLeast(canvasElement, 22);
    },
};

/**
 * fitMonth at 1920×1080: the page leaves the calendar 1100px wide and about
 * 480px tall. The cells are 152px squares (roomy, two lines at 22px), so a
 * month is far taller than the 480px — the viewport shows a few rows at a
 * time and scrolls through the month. Days 8 and 11 are selected, so their
 * amounts render as container chips.
 */
export const FitMonthAt1080p: Story = {
    parameters: { rootFontSize: '16px' },
    globals: { viewport: { value: 'desktop1080', isRotated: false } },
    args: FIT_ARGS,
    render: args => ({
        props: { ...args, dayData: buildDenseDayData(), selectedKeys: buildSelectedKeys() },
        template: `<div style="width: 1100px; height: 480px;">${FIT_TEMPLATE}</div>`,
    }),
    play: async ({ canvasElement }) => {
        await expectSquareFit(canvasElement, 1920);
        await expectAmountsAtLeast(canvasElement, 22);
    },
};

/**
 * fitMonth at 1366×768: 900px wide and only 260px tall. The width still
 * makes 124px squares (roomy), so the block is several times the viewport's
 * height; the proof here is that the sixth week is in the block and the
 * block's bottom is inside the scroll range, however little of the month is
 * on screen at once.
 */
export const FitMonthAt768: Story = {
    parameters: { rootFontSize: '16px' },
    globals: { viewport: { value: 'desktop768', isRotated: false } },
    args: FIT_ARGS,
    render: args => ({
        props: { ...args, dayData: buildDenseDayData(), selectedKeys: new Set<string>() },
        template: `<div style="width: 900px; height: 260px;">${FIT_TEMPLATE}</div>`,
    }),
    play: async ({ canvasElement }) => {
        await expectSquareFit(canvasElement, 1366);
        await expectAmountsAtLeast(canvasElement, 22);
    },
};

/**
 * A six-week month on a 1440×700 laptop: 1200px wide, 640px tall. The cells
 * are 166px squares, so the block (header + 6 rows) is taller than the
 * viewport and the month scrolls. Besides the shared proof, the keyboard
 * path: ArrowDown from Sunday the 23rd (week five) reaches Sunday the 30th
 * (week six), which is below the fold; the browser scrolls it into view, it
 * stays there once the month-edge snap has had its chance to fire (it stands
 * down for a block taller than the viewport), and its focus ring — an inset
 * box-shadow — is painted inside the block, not clipped by it.
 */
export const FitMonthSixWeeksAt1440x700: Story = {
    parameters: { rootFontSize: '16px' },
    globals: { viewport: { value: 'laptop700', isRotated: false } },
    args: FIT_ARGS,
    render: args => ({
        props: { ...args, dayData: buildDenseDayData(), selectedKeys: new Set<string>() },
        template: `<div style="width: 1200px; height: 640px;">${FIT_TEMPLATE}</div>`,
    }),
    play: async ({ canvasElement }) => {
        const cell = await expectSquareFit(canvasElement, 1440);
        const { expect, userEvent, waitFor } = await import('storybook/test');
        await expect(cell).toBeGreaterThanOrEqual(FIT_ROOMY_REM * 16);
        const viewport = canvasElement.querySelector<HTMLElement>('.lib-grid-calendar-scroll-container')!;
        const block = canvasElement.querySelector<HTMLElement>('[data-month-key="2026-08"]')!;
        await expect(block.getBoundingClientRect().height).toBeGreaterThan(viewport.clientHeight);

        const day = (key: string): HTMLButtonElement =>
            canvasElement.querySelector<HTMLButtonElement>(`[data-date-key="${key}"]`)!;
        day('2026-08-23').focus();
        await expect(document.activeElement).toBe(day('2026-08-23'));
        await userEvent.keyboard('{ArrowDown}');
        await waitFor(() => expect(document.activeElement).toBe(day('2026-08-30')));

        const inView = async (): Promise<void> => {
            const rect = day('2026-08-30').getBoundingClientRect();
            const view = viewport.getBoundingClientRect();
            await expect(rect.top).toBeGreaterThanOrEqual(view.top - 0.5);
            await expect(rect.bottom).toBeLessThanOrEqual(view.bottom + 0.5);
            await expect(rect.bottom).toBeLessThanOrEqual(block.getBoundingClientRect().bottom + 0.5);
        };
        await waitFor(inView);
        // The snap debounce is 140ms; a block taller than the viewport must
        // leave the scroll where the focused day put it.
        await new Promise(resolve => setTimeout(resolve, 400));
        await inView();
        await expect(document.activeElement).toBe(day('2026-08-30'));
        await expect(getComputedStyle(day('2026-08-30')).boxShadow).toContain('inset');
    },
};

/**
 * A six-week month on a 390×844 phone, edge to edge (no canvas padding, so
 * the calendar has the full 390px). The cells are 51px squares: the compact
 * rung, one line per day. Both a six-week and a five-week block fit the
 * viewport here, so the scroll settles on month edges, and the month that
 * follows August starts right under its sixth week — no padding to six rows.
 */
export const FitMonthSixWeeksAt390: Story = {
    parameters: { rootFontSize: '16px', layout: 'fullscreen' },
    globals: { viewport: { value: 'phone390', isRotated: false } },
    args: FIT_ARGS,
    render: args => ({
        props: { ...args, dayData: buildDenseDayData(), selectedKeys: new Set<string>() },
        template: `<div style="width: 100%; height: 844px;">${FIT_TEMPLATE}</div>`,
    }),
    play: async ({ canvasElement }) => {
        const cell = await expectSquareFit(canvasElement, 390);
        const { expect } = await import('storybook/test');
        await expect(cell).toBeLessThan(FIT_COMPACT_REM * 16);
        await expect(cell).toBeGreaterThanOrEqual(FIT_TINY_REM * 16);
        const august = canvasElement.querySelector<HTMLElement>('[data-month-key="2026-08"]')!;
        const september = canvasElement.querySelector<HTMLElement>('[data-month-key="2026-09"]')!;
        // September's block begins where August's ends: six rows, no seventh.
        await expect(september.getBoundingClientRect().top).toBeCloseTo(
            august.getBoundingClientRect().bottom,
            0,
        );
        await expect(august.getBoundingClientRect().height).toBeGreaterThan(
            september.getBoundingClientRect().height,
        );
    },
};

/**
 * The tiny rung: a 320px-wide container makes 41px squares, under the 3rem
 * one-line floor, so a day keeps its number and a net-direction dot and the
 * figures live in the tooltip and the accessible name.
 */
export const FitMonthTinyCells: Story = {
    args: FIT_ARGS,
    render: args => ({
        props: { ...args, dayData: buildDenseDayData(), selectedKeys: new Set<string>() },
        template: `<div style="width: 320px; height: 600px;">${FIT_TEMPLATE}</div>`,
    }),
    play: async ({ canvasElement }) => {
        const cell = await expectSquareFit(canvasElement, null);
        const { expect } = await import('storybook/test');
        await expect(cell).toBeLessThan(FIT_TINY_REM * 16);
    },
};

// ── Scrolling at a 1.25 UI scale ───────────────────────────────────────────

/** A year of months, so a scroll crosses several month boundaries. */
const YEAR_ARGS = {
    dayData: buildDenseDayData(),
    dateRangeStart: new Date(2026, 0, 1),
    dateRangeEnd: new Date(2026, 11, 31),
    initialDate: new Date(2026, 0, 1),
    bufferMonths: 1,
};

const YEAR_TEMPLATE = `
            <lib-grid-calendar
                [dayData]="dayData"
                [dateRangeStart]="dateRangeStart"
                [dateRangeEnd]="dateRangeEnd"
                [initialDate]="initialDate"
                [bufferMonths]="bufferMonths"
                [fitMonth]="fitMonth"
                style="display: block; height: 100%;" />`;

/**
 * The proof that the virtual scroller's month heights agree with the DOM:
 * scrolls `distancePx` in `stepPx` steps and, at every step, holds the first
 * month block reaching below the viewport's top edge (the one under it, or
 * the next one when the edge is in the gap between months) to the distance
 * scrolled. When the
 * scroller re-renders a range it places the content at the offset it
 * computes from its heights; a height that disagrees with the block's
 * rendered one (a 16px-root estimate under a 20px root, a 32px month gap
 * where the stylesheet draws 2rem) moves the block by the difference — the
 * jump at a month boundary this rules out. Also requires the scroll to
 * have crossed at least three month boundaries, so the proof covers them.
 */
async function expectScrollWithoutJumps(
    canvasElement: HTMLElement,
    distancePx: number,
    stepPx: number,
): Promise<void> {
    const { expect, waitFor } = await import('storybook/test');
    await waitFor(async () => {
        await expect(
            canvasElement.querySelector('.lib-grid-calendar-scroll-container.is-ready'),
        ).toBeTruthy();
    });
    const viewport = canvasElement.querySelector<HTMLElement>('.lib-grid-calendar-scroll-container')!;
    const frames = (): Promise<void> =>
        new Promise(resolve =>
            requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
        );
    const blockAtTop = (): HTMLElement | undefined => {
        const y = viewport.getBoundingClientRect().top + 1;
        return Array.from(canvasElement.querySelectorAll<HTMLElement>('.month-block'))
            .filter(block => block.getBoundingClientRect().bottom > y)
            .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0];
    };

    const crossed = new Set<string>();
    for (let travelled = 0; travelled < distancePx; travelled += stepPx) {
        const before = blockAtTop();
        await expect(before).toBeTruthy();
        const key = before!.dataset['monthKey']!;
        crossed.add(key);
        const top = before!.getBoundingClientRect().top;
        const start = viewport.scrollTop;
        viewport.scrollTop = start + stepPx;
        await frames();
        const moved = viewport.scrollTop - start;
        const after = canvasElement.querySelector<HTMLElement>(`[data-month-key="${key}"]`);
        if (after) {
            await expect(Math.abs(after.getBoundingClientRect().top - (top - moved))).toBeLessThanOrEqual(1);
        }
        if (moved === 0) break;
    }
    await expect(crossed.size).toBeGreaterThanOrEqual(4);
}

/**
 * Scrolling mode at `--lib-ui-scale: 1.25`, through a year of months. The
 * scroller estimates unrendered months from its design header and month
 * gap laid out at the root it measures (56 and 32 at 16px, 70 and 40 at
 * 20px), and adds that gap to every block it measures, so the blocks it
 * places match the ones the stylesheet draws in rem. Excluded from the docs
 * page, where the scale would leak into the other stories (VRT is already
 * off for this component).
 */
export const ScrollingAtScale: Story = {
    args: { ...YEAR_ARGS },
    globals: { uiScale: '1.25' },
    parameters: { docs: { disable: true } },
    render: args => ({
        props: { ...args, fitMonth: false },
        template: `<div style="width: 560px; height: 460px;">${YEAR_TEMPLATE}</div>`,
    }),
    play: async ({ canvasElement }) => {
        await expectScrollWithoutJumps(canvasElement, 4000, 120);
    },
};

/**
 * Fit mode at `--lib-ui-scale: 1.25`, through a year of months: square cells
 * from the width less the wrapper's 1.5rem at the scaled root, the header
 * measured, and the scroller handed both, so block edges land where the
 * scroller computes them. Every block is taller than the 460px viewport, so
 * the month-edge snap stands down and the scroll is the test's alone.
 */
export const FitMonthAtScale: Story = {
    args: { ...YEAR_ARGS },
    globals: { uiScale: '1.25' },
    parameters: { docs: { disable: true } },
    render: args => ({
        props: { ...args, fitMonth: true },
        template: `<div style="width: 700px; height: 460px;">${YEAR_TEMPLATE}</div>`,
    }),
    play: async ({ canvasElement }) => {
        await expectScrollWithoutJumps(canvasElement, 4000, 120);
    },
};
