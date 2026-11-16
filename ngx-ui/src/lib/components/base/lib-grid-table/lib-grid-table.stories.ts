import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    signal,
    viewChild,
    type TemplateRef,
} from '@angular/core';
import { LibGridTableComponent } from './lib-grid-table.component';
import type {
    GridTableCellContext,
    GridTableColumnDef,
    RowActivationMode,
} from './lib-grid-table.types';

/**
 * Accessible virtualized grid table. This story renders a small, fixed dataset
 * with a few columns to prove the catalog mounts the CDK-virtual-scroll grid in
 * a real browser. The grid is `role="grid"` with proper header cells, so it
 * passes the axe gate without any extra wiring.
 */
interface Person {
    id: number;
    name: string;
    role: string;
    location: string;
}

const ROWS: Person[] = [
    { id: 1, name: 'Ada Lovelace', role: 'Engineer', location: 'London' },
    { id: 2, name: 'Alan Turing', role: 'Mathematician', location: 'Manchester' },
    { id: 3, name: 'Grace Hopper', role: 'Admiral', location: 'New York' },
    { id: 4, name: 'Katherine Johnson', role: 'Mathematician', location: 'Virginia' },
    { id: 5, name: 'Dennis Ritchie', role: 'Engineer', location: 'New Jersey' },
];

const COLUMNS: GridTableColumnDef<Person>[] = [
    { id: 'name', header: 'Name', sortable: true, valueAccessor: (r) => r.name },
    { id: 'role', header: 'Role', valueAccessor: (r) => r.role },
    { id: 'location', header: 'Location', valueAccessor: (r) => r.location },
];

const rowKey = (row: Person) => row.id;

const meta: Meta<LibGridTableComponent<Person>> = {
    title: 'Base/Grid Table',
    component: LibGridTableComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibGridTableComponent] })],
    // Play-function assertions in this file are a real gate: a failed
    // interaction fails the suite. See `playGate` in .storybook/test-runner.ts
    // — without it every `await expect(...)` below is decorative.
    parameters: { playGate: true },
    argTypes: {
        selectionMode: {
            control: 'inline-radio',
            options: ['none', 'single', 'multi'],
            description: 'Row selection mode',
        },
        loading: { control: 'boolean' },
        viewportHeight: { control: 'text' },
        ariaLabel: { control: 'text' },
    },
    args: {
        dataSource: ROWS,
        columns: COLUMNS,
        rowKey,
        selectionMode: 'single',
        loading: false,
        viewportHeight: '260px',
        ariaLabel: 'People',
    },
    render: (args) => ({
        props: { ...args, rowKey },
        template: `
            <div style="width: 520px;">
                <lib-grid-table
                    [dataSource]="dataSource"
                    [columns]="columns"
                    [rowKey]="rowKey"
                    [selectionMode]="selectionMode"
                    [loading]="loading"
                    [viewportHeight]="viewportHeight"
                    [ariaLabel]="ariaLabel" />
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibGridTableComponent<Person>>;

export const Default: Story = {};

/**
 * The header checkbox is a tri-state over the rows currently displayed, and it
 * is symmetric: checking it selects every selectable row, unchecking clears
 * them. The play function walks none → all → none, which is the regression
 * this story exists to hold — "checking checks them all, unchecking does
 * nothing" was live behavior.
 */
export const MultiSelect: Story = {
    args: { selectionMode: 'multi' },
    play: async ({ canvasElement }) => {
        const { expect, waitFor, userEvent } = await import('storybook/test');

        const headerBox = canvasElement.querySelector<HTMLInputElement>(
            'thead .checkbox-cell input[type="checkbox"]',
        )!;
        const rowBoxes = () =>
            Array.from(
                canvasElement.querySelectorAll<HTMLInputElement>(
                    'tbody .checkbox-cell input[type="checkbox"]',
                ),
            );

        await expect(rowBoxes().length).toBe(ROWS.length);
        await expect(rowBoxes().every(box => !box.checked)).toBe(true);

        await userEvent.click(headerBox);
        await waitFor(() => expect(rowBoxes().every(box => box.checked)).toBe(true));
        await expect(headerBox.checked).toBe(true);
        await expect(headerBox.indeterminate).toBe(false);

        await userEvent.click(headerBox);
        await waitFor(() => expect(rowBoxes().some(box => box.checked)).toBe(false));
        await expect(headerBox.checked).toBe(false);

        // Selecting one row leaves the header partially filled, not checked.
        await userEvent.click(rowBoxes()[1]);
        await waitFor(() => expect(headerBox.indeterminate).toBe(true));
        await expect(headerBox.checked).toBe(false);

        // Leave the story on a resting state for the screenshot.
        await userEvent.click(rowBoxes()[1]);
        await waitFor(() => expect(headerBox.indeterminate).toBe(false));
    },
};

// ── Sortable + filterable header ───────────────────────────────────────────

/**
 * A column that is both sortable and filterable: the case the axe gate never
 * saw while every story column was `sortable` alone. Sort and filter are
 * sibling `<button>`s inside the header cell; before LIB-26 the header host
 * was `role="button"` wrapping the filter button (axe `nested-interactive`).
 * Rendering it here puts the header under the axe gate; the play function
 * pins the structure and that the sort button sorts.
 *
 * Out of VRT: it has no committed baseline, and Default already covers the
 * header's look.
 */
export const SortableAndFilterable: Story = {
    args: {
        columns: [
            { id: 'name', header: 'Name', sortable: true, filterable: true, valueAccessor: (r) => r.name },
            { id: 'role', header: 'Role', filterable: true, valueAccessor: (r) => r.role },
            { id: 'location', header: 'Location', sortable: true, valueAccessor: (r) => r.location },
        ],
    },
    parameters: { vrt: { disable: true } },
    play: async ({ canvasElement }) => {
        const { expect, waitFor, userEvent } = await import('storybook/test');

        const nameTh = canvasElement.querySelectorAll<HTMLElement>('thead th')[0];
        const header = nameTh.querySelector<HTMLElement>('lib-grid-table-header')!;
        const sort = header.querySelector<HTMLButtonElement>('button.header-sort-button')!;
        const filter = header.querySelector<HTMLButtonElement>('button.header-filter-button')!;

        await expect(canvasElement.querySelector('thead [role="button"]')).toBeNull();
        await expect(canvasElement.querySelector('thead button button')).toBeNull();
        await expect(sort.parentElement).toBe(header);
        await expect(filter.parentElement).toBe(header);
        await expect(sort).toHaveAccessibleName('Sort by Name');
        await expect(filter).toHaveAccessibleName('Filter by Name');

        await expect(nameTh).toHaveAttribute('aria-sort', 'none');
        await userEvent.click(sort);
        await waitFor(() => expect(nameTh).toHaveAttribute('aria-sort', 'ascending'));
        // Focus stays on the button pressed, not redirected to another header.
        await expect(document.activeElement).toBe(sort);

        // The filter button never sorts.
        await userEvent.click(filter);
        await expect(nameTh).toHaveAttribute('aria-sort', 'ascending');

        // Back to the resting state.
        await userEvent.click(sort);
        await userEvent.click(sort);
        await waitFor(() => expect(nameTh).toHaveAttribute('aria-sort', 'none'));
    },
};

// ── Long list at a 1.25 UI scale ───────────────────────────────────────────

const LONG_ROW_COUNT = 300;

const LONG_ROWS: Person[] = Array.from({ length: LONG_ROW_COUNT }, (_, i) => ({
    ...ROWS[i % ROWS.length],
    id: i + 1,
    name: `${ROWS[i % ROWS.length].name} ${i + 1}`,
}));

/**
 * Three hundred rows at `--lib-ui-scale: 1.25` (the toolbar's 1.25×, pinned
 * here per story), scrolled to the end. Rows are `max(52px, 3.25rem)` in the
 * stylesheet and the virtual scroller lays them out from the same formula at
 * the root font size it measures, so the proof is that the two agree: the
 * spacer the scroller sizes is the rows' rendered height times their count,
 * and after a scroll to the end the last row ends exactly where the viewport
 * does, with no blank gap under it and no row pushed past the edge. Before
 * the scroller followed the root font, 'fixed' mode drifted at any scale
 * other than 1: the estimate stayed at 52 while the rows grew.
 *
 * The wrapper has a height of its own: the viewport is `flex: 1` in a
 * `height: 100%` column, so under the meta's auto-height wrapper it
 * collapses to nothing and there is no scroll range to test. It is wider
 * than the meta's too, so no name wraps to a second line at 1.25: these are
 * single-line rows, the case the default row height describes.
 *
 * Excluded from the docs page, where every story shares one document root
 * and the scale would leak into the others, and from VRT: the play function
 * is the assertion, and a screenshot of row 300 adds nothing to it.
 */
export const LongListAtScale: Story = {
    args: { dataSource: LONG_ROWS, selectionMode: 'none', ariaLabel: 'People, 300 rows' },
    globals: { uiScale: '1.25' },
    parameters: { docs: { disable: true }, vrt: { disable: true } },
    render: (args) => ({
        props: { ...args, rowKey },
        template: `
            <div style="width: 720px; height: 400px;">
                <lib-grid-table
                    [dataSource]="dataSource"
                    [columns]="columns"
                    [rowKey]="rowKey"
                    [selectionMode]="selectionMode"
                    viewportHeight="100%"
                    [ariaLabel]="ariaLabel" />
            </div>
        `,
    }),
    play: async ({ canvasElement }) => {
        const { expect, waitFor } = await import('storybook/test');

        const viewport = canvasElement.querySelector<HTMLElement>(
            'cdk-virtual-scroll-viewport',
        )!;
        const row = (index: number) =>
            canvasElement.querySelector<HTMLElement>(`tbody tr[data-row-index="${index}"]`);

        await waitFor(() => expect(row(0)).toBeTruthy());

        // The scale took: the row is the stylesheet's `max(52px, 3.25rem)` at
        // this root — 65px in the material look (16px × 1.25). The retro look's
        // root is 60% of that (12px), where the 52px floor holds, so the row is
        // 52 there; the theme matrix runs this story in both.
        const rowHeight = row(0)!.getBoundingClientRect().height;
        const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize);
        await expect(rowHeight).toBeCloseTo(Math.max(52, 3.25 * rootPx), 0);

        // The scroller's estimate IS the rendered height: the spacer it sizes
        // the scroll range with is rows × that height, within a pixel of
        // layout rounding over 300 rows.
        const spacer = viewport.querySelector<HTMLElement>('.cdk-virtual-scroll-spacer')!;
        await expect(
            Math.abs(spacer.getBoundingClientRect().height - rowHeight * LONG_ROW_COUNT),
        ).toBeLessThan(1);

        // To the end: the last row renders, and ends where the viewport does.
        viewport.scrollTop = viewport.scrollHeight;
        await waitFor(() => expect(row(LONG_ROW_COUNT - 1)).toBeTruthy());
        await waitFor(async () => {
            const last = row(LONG_ROW_COUNT - 1)!.getBoundingClientRect();
            const edge = viewport.getBoundingClientRect().bottom;
            await expect(Math.abs(last.bottom - edge)).toBeLessThan(1);
        });

        // No overlap either: the rendered rows tile the viewport bottom-up,
        // each one starting where the one above it ends.
        const rendered = Array.from(
            canvasElement.querySelectorAll<HTMLElement>('tbody tr[data-row-index]'),
        ).map(tr => tr.getBoundingClientRect());
        for (let i = 1; i < rendered.length; i++) {
            await expect(Math.abs(rendered[i].top - rendered[i - 1].bottom)).toBeLessThan(0.5);
        }
    },
};

// ── Two-stage activation ───────────────────────────────────────────────────

interface Booking {
    id: number;
    date: string;
    guest: string;
}

const BOOKINGS: Booking[] = [
    { id: 1, date: '2026-07-21', guest: 'Ada Lovelace' },
    { id: 2, date: '2026-07-20', guest: 'Alan Turing' },
    { id: 3, date: '2026-07-18', guest: 'Grace Hopper' },
];

/**
 * A grid whose date column holds a real control, plus a readout of how many
 * times that control was actually activated. The play function reads the
 * readout rather than guessing from the DOM.
 */
@Component({
    selector: 'lib-story-two-stage-grid',
    standalone: true,
    imports: [LibGridTableComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div style="width: max(520px, 32.5rem); height: max(260px, 16.25rem); display: flex; flex-direction: column;">
            <lib-grid-table
                style="flex: 1; min-height: 0;"
                [dataSource]="rows"
                [columns]="columns()"
                [rowKey]="rowKey"
                selectionMode="multi"
                [rowActivation]="rowActivation()"
                viewportHeight="100%"
                ariaLabel="Bookings" />
        </div>
        <p class="picker-readout" style="margin: 0.75rem 0 0; font: var(--ui-body-medium);">
            Pickers opened: <strong data-testid="picker-count">{{ pickerOpens() }}</strong>
        </p>

        <ng-template #dateCell let-row>
            <button
                type="button"
                class="date-trigger"
                style="all: unset; cursor: pointer; padding: 0 0.75rem; line-height: 52px;"
                (click)="openPicker()">
                {{ row.date }}
            </button>
        </ng-template>
    `,
})
class StoryTwoStageGridComponent {
    readonly rowActivation = input<RowActivationMode>('two-stage');

    protected readonly rows = BOOKINGS;
    protected readonly rowKey = (row: Booking): number => row.id;
    protected readonly pickerOpens = signal(0);

    protected openPicker(): void {
        this.pickerOpens.update(n => n + 1);
    }

    private readonly dateCell = viewChild<TemplateRef<GridTableCellContext<Booking>>>('dateCell');
    protected readonly columns = computed<GridTableColumnDef<Booking>[]>(() => [
        { id: 'date', header: 'Date', width: 'max(160px, 10rem)', cellTemplate: this.dateCell() },
        { id: 'guest', header: 'Guest', valueAccessor: row => row.guest },
    ]);
}

type TwoStageStory = StoryObj<StoryTwoStageGridComponent>;

/**
 * `rowActivation="two-stage"`: the first click on an unselected row only
 * selects it — the date cell's button underneath never fires. Once the row is
 * selected, the same click opens the picker. The play function proves both
 * halves in a real browser, plus the keyboard half: a cell's control is a tab
 * stop only while its row is selected.
 */
export const TwoStageActivation: TwoStageStory = {
    parameters: { playGate: true },
    decorators: [moduleMetadata({ imports: [StoryTwoStageGridComponent] })],
    render: () => ({ template: `<lib-story-two-stage-grid />` }),
    play: async ({ canvasElement }) => {
        const { expect, waitFor, userEvent } = await import('storybook/test');

        const count = () =>
            Number(
                canvasElement.querySelector<HTMLElement>('[data-testid="picker-count"]')!
                    .textContent,
            );
        const row = (id: number) =>
            canvasElement.querySelector<HTMLElement>(`tbody tr[data-row-key="${id}"]`)!;
        const trigger = (id: number) =>
            row(id).querySelector<HTMLButtonElement>('.date-trigger')!;

        await waitFor(() => expect(row(2)).toBeTruthy());

        // Stage 1 — the click lands on the button and does nothing but select.
        await userEvent.click(trigger(2));
        await waitFor(() => expect(row(2).getAttribute('aria-selected')).toBe('true'));
        await expect(count()).toBe(0);
        await expect(row(1).getAttribute('aria-selected')).toBe('false');
        await expect(row(3).getAttribute('aria-selected')).toBe('false');

        // Stage 2 — the row is selected, so the cell owns the click.
        await userEvent.click(trigger(2));
        await waitFor(() => expect(count()).toBe(1));
        await expect(row(2).getAttribute('aria-selected')).toBe('true');

        // Clicking another row moves the whole selection there, silently.
        await userEvent.click(trigger(3));
        await waitFor(() => expect(row(3).getAttribute('aria-selected')).toBe('true'));
        await expect(row(2).getAttribute('aria-selected')).toBe('false');
        await expect(count()).toBe(1);

        // Keyboard half: only the selected row's control is tabbable.
        await expect(trigger(3).getAttribute('tabindex')).not.toBe('-1');
        await expect(trigger(1).getAttribute('tabindex')).toBe('-1');
        await expect(trigger(2).getAttribute('tabindex')).toBe('-1');
    },
};

/**
 * The default `immediate` mode, unchanged. A click on a cell's control goes
 * straight to that control — no selection stage in front of it — and,
 * as before two-stage existed, does not select the row either (the grid leaves
 * clicks on buttons/inputs/links to the widget). Selection comes from clicking
 * the row itself. Every consumer that has not opted in still gets exactly this.
 */
export const ImmediateActivation: TwoStageStory = {
    parameters: { playGate: true },
    decorators: [moduleMetadata({ imports: [StoryTwoStageGridComponent] })],
    render: () => ({
        template: `<lib-story-two-stage-grid rowActivation="immediate" />`,
    }),
    play: async ({ canvasElement }) => {
        const { expect, waitFor, userEvent } = await import('storybook/test');

        const count = () =>
            Number(
                canvasElement.querySelector<HTMLElement>('[data-testid="picker-count"]')!
                    .textContent,
            );
        const row = (id: number) =>
            canvasElement.querySelector<HTMLElement>(`tbody tr[data-row-key="${id}"]`)!;

        await waitFor(() => expect(row(2)).toBeTruthy());

        // The very first click reaches the control — no selection stage.
        await userEvent.click(row(2).querySelector<HTMLButtonElement>('.date-trigger')!);
        await waitFor(() => expect(count()).toBe(1));
        await expect(row(2).getAttribute('aria-selected')).toBe('false');

        // Clicking the row itself is what selects in this mode.
        await userEvent.click(row(2).querySelectorAll<HTMLElement>('td')[2]);
        await waitFor(() => expect(row(2).getAttribute('aria-selected')).toBe('true'));
        await expect(count()).toBe(1);

        // And every control stays reachable by keyboard, selected or not.
        await expect(
            row(1).querySelector<HTMLButtonElement>('.date-trigger')!.getAttribute('tabindex'),
        ).toBe(null);
    },
};
