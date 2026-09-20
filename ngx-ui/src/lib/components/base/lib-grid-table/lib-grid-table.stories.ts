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
 * nothing" was live behaviour.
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
        <div style="width: 520px; height: 260px; display: flex; flex-direction: column;">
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
        { id: 'date', header: 'Date', width: '160px', cellTemplate: this.dateCell() },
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
