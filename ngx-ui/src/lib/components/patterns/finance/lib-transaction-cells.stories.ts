import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    viewChild,
    type TemplateRef,
} from '@angular/core';
import { LibGridTableComponent } from '../../base/lib-grid-table/lib-grid-table.component';
import type {
    GridTableCellContext,
    GridTableColumnDef,
} from '../../base/lib-grid-table/lib-grid-table.types';
import { LibCurrencyCellComponent } from '../../base/lib-editable-cell/lib-currency-cell.component';
import { LibDateCellComponent } from '../../base/lib-editable-cell/lib-date-cell.component';
import { LibObjectCellComponent } from '../../base/lib-editable-cell/lib-object-cell.component';
import { LibInfoPillComponent } from '../../base/lib-info-pill/lib-info-pill.component';
import { LibCategoryChipComponent } from './lib-category-chip.component';
import { PFC_PRIMARY_DISPLAY, pfcPrimaryDisplay } from './pfc-display';

/**
 * Visual contract for the shared transaction-cell presentation used by BOTH
 * the tt-budget transactions table and the tt-marketing landing demo.
 *
 * - `lib-category-chip` groups any Plaid category token under its parent
 *   primary: parent icon + parent label on the parent's `--ui-<tone>-container`
 *   pair (AA-guaranteed in light and dark).
 * - The composed table shows the `readonly` mode of the editable cells:
 *   full enabled visuals, no editor, plus the `.lib-tx-cell-wrapper` layout
 *   with a trailing pending pill.
 */

interface DemoTx {
    id: number;
    /** Plaid sign convention: positive = outflow. */
    amount: number;
    date: string;
    payee: string;
    category: string;
    pending?: boolean;
}

const ROWS: DemoTx[] = [
    {
        id: 1,
        amount: 5.4,
        date: '2026-07-21',
        payee: 'Cloud Nine Coffee',
        category: 'FOOD_AND_DRINK_COFFEE',
        pending: true,
    },
    { id: 2, amount: 62.18, date: '2026-07-20', payee: 'Grocery Basket', category: 'FOOD_AND_DRINK_GROCERIES' },
    { id: 3, amount: -2450, date: '2026-07-18', payee: 'Paycheck — Acme Corp', category: 'INCOME_WAGES' },
    { id: 4, amount: 1450, date: '2026-07-15', payee: 'Maple Court Apartments', category: 'RENT_AND_UTILITIES_RENT' },
    { id: 5, amount: 14.3, date: '2026-07-14', payee: 'Loop Ride Share', category: 'TRANSPORTATION_TAXIS_AND_RIDE_SHARES' },
];

@Component({
    selector: 'lib-story-transaction-cells-table',
    imports: [
        LibGridTableComponent,
        LibCurrencyCellComponent,
        LibDateCellComponent,
        LibObjectCellComponent,
        LibInfoPillComponent,
        LibCategoryChipComponent,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <!-- Bounded stage: the grid's viewport is a flex child, so an
             auto-height host collapses it to 0 (flex-basis beats the inline
             height). Same pattern as the app/demo: fixed stage + 100%. The
             stage and the columns are max(<px>, <px/16 rem>), the lib's box
             idiom: today's size at UI scale 1, growing with the text past it
             (VRT also runs at 1.25, where px columns cut an amount short). -->
        <div style="max-width: max(760px, 47.5rem); height: max(360px, 22.5rem); display: flex; flex-direction: column;">
            <lib-grid-table
                style="flex: 1; min-height: 0;"
                [dataSource]="rows"
                [columns]="columns()"
                [rowKey]="rowKey"
                [selectionMode]="selectionMode()"
                [selectedKeys]="initialSelection()"
                [rowHeight]="52"
                viewportHeight="100%"
                ariaLabel="Sample transactions" />
        </div>

        <ng-template #amountCell let-row>
            <lib-currency-cell [value]="-row.amount" [readonly]="true" />
        </ng-template>

        <ng-template #dateCell let-row>
            <lib-date-cell [value]="row.date" [readonly]="true" />
        </ng-template>

        <ng-template #payeeCell let-row>
            <div class="lib-tx-cell-wrapper">
                <lib-object-cell label="Payee" [displayText]="row.payee" [readonly]="true" />
                @if (row.pending) {
                <lib-info-pill variant="warn">Pending</lib-info-pill>
                }
            </div>
        </ng-template>

        <ng-template #categoryCell let-row>
            <lib-object-cell
                label="Category"
                [displayText]="categoryLabel(row.category)"
                [readonly]="true">
                <ng-template #displayTemplate>
                    <lib-category-chip [category]="row.category" />
                </ng-template>
            </lib-object-cell>
        </ng-template>
    `,
})
class StoryTransactionCellsTableComponent {
    protected readonly rows = ROWS;
    protected readonly rowKey = (row: DemoTx): number => row.id;

    readonly selectionMode = input<'single' | 'multi'>('single');
    /** Pre-selected row ids — exercises chips ON the selected-row wash. */
    readonly selectedIds = input<number[]>([]);
    protected readonly initialSelection = computed(() => new Set<string | number>(this.selectedIds()));

    private readonly amountCell =
        viewChild<TemplateRef<GridTableCellContext<DemoTx>>>('amountCell');
    private readonly dateCell = viewChild<TemplateRef<GridTableCellContext<DemoTx>>>('dateCell');
    private readonly payeeCell = viewChild<TemplateRef<GridTableCellContext<DemoTx>>>('payeeCell');
    private readonly categoryCell =
        viewChild<TemplateRef<GridTableCellContext<DemoTx>>>('categoryCell');

    protected readonly columns = computed<GridTableColumnDef<DemoTx>[]>(() => [
        { id: 'amount', header: 'Amount', width: 'max(125px, 7.8125rem)', cellTemplate: this.amountCell() },
        { id: 'date', header: 'Date', width: 'max(150px, 9.375rem)', cellTemplate: this.dateCell() },
        { id: 'payee', header: 'Payee', width: 'max(220px, 13.75rem)', cellTemplate: this.payeeCell() },
        {
            id: 'category',
            header: 'Category',
            width: '1fr',
            minWidth: 'max(240px, 15rem)',
            cellTemplate: this.categoryCell(),
        },
    ]);

    protected categoryLabel(token: string): string {
        return pfcPrimaryDisplay(token)?.label ?? token;
    }
}

const CHIP_SAMPLES = PFC_PRIMARY_DISPLAY.map(d => d.primary);

const meta: Meta = {
    title: 'Finance/Transaction Cells',
    tags: ['autodocs'],
    decorators: [
        moduleMetadata({
            imports: [LibCategoryChipComponent, StoryTransactionCellsTableComponent],
        }),
    ],
};

export default meta;
type Story = StoryObj;

/** Every curated primary, plus detailed-token and unknown-token fallbacks. */
export const CategoryChips: Story = {
    render: () => ({
        props: { primaries: CHIP_SAMPLES },
        template: `
            <div style="display: flex; flex-wrap: wrap; gap: 8px; max-width: 720px;">
                @for (primary of primaries; track primary) {
                    <lib-category-chip [category]="primary" />
                }
                <lib-category-chip category="FOOD_AND_DRINK_COFFEE" />
                <lib-category-chip category="MY_CUSTOM_CATEGORY" />
                <lib-category-chip [category]="null" />
            </div>
        `,
    }),
};

/** Read-only composed table — the app/demo shared presentation. */
export const ReadonlyTable: Story = {
    render: () => ({
        template: `<lib-story-transaction-cells-table />`,
    }),
};

/**
 * Chips sitting ON the selected-row wash (checkbox selection). Guards the
 * WCAG 1.4.11 class of bug where a tinted chip dissolves into a tinted row
 * state — the chip's self-carried hairline must keep it distinct here.
 */
export const SelectedRows: Story = {
    render: () => ({
        template: `<lib-story-transaction-cells-table selectionMode="multi" [selectedIds]="[1, 2, 3]" />`,
    }),
};
