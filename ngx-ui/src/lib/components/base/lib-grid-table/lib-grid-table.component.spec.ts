import { TestBed, type ComponentFixture } from '@angular/core/testing';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    signal,
    viewChild,
    type TemplateRef,
} from '@angular/core';
import { describe, it, expect, beforeEach } from 'vitest';
import { LibGridTableComponent } from './lib-grid-table.component';
import type {
    GridTableCellContext,
    GridTableColumnDef,
    RowActivationMode,
} from './lib-grid-table.types';

/**
 * The two user-visible contracts this file exists for:
 *
 * 1. The header checkbox is symmetric — check selects every selectable row,
 *    uncheck clears them, both the way round through the `selectedKeys` model.
 * 2. Two-stage row activation — the first click on an unselected row only
 *    selects it; the cell's control fires on the next click.
 */

interface Row {
    id: number;
    date: string;
    payee: string;
    /** Grouping rows sit in the same array and cannot be selected. */
    isGroupHeader?: boolean;
}

const ROWS: Row[] = [
    { id: 0, date: '', payee: 'July', isGroupHeader: true },
    { id: 1, date: '2026-07-21', payee: 'Cloud Nine Coffee' },
    { id: 2, date: '2026-07-20', payee: 'Grocery Basket' },
    { id: 3, date: '2026-07-18', payee: 'Paycheck' },
];

@Component({
    standalone: true,
    imports: [LibGridTableComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <lib-grid-table
            [dataSource]="rows"
            [columns]="columns()"
            [rowKey]="rowKey"
            selectionMode="multi"
            [rowActivation]="rowActivation()"
            [isRowSelectable]="isRowSelectable"
            [(selectedKeys)]="selected"
            viewportHeight="400px"
            ariaLabel="Rows" />

        <ng-template #dateCell let-row>
            <button type="button" class="date-trigger" (click)="openPicker(row)">
                {{ row.date }}
            </button>
        </ng-template>
    `,
})
class HostComponent {
    readonly rows = ROWS;
    readonly rowKey = (row: Row): number => row.id;
    readonly isRowSelectable = (row: Row): boolean => !row.isGroupHeader;
    readonly rowActivation = signal<RowActivationMode>('two-stage');
    readonly selected = signal<Set<string | number>>(new Set());

    /** Rows whose "date picker" was opened, in order. */
    readonly pickerOpens: number[] = [];
    openPicker(row: Row): void {
        this.pickerOpens.push(row.id);
    }

    private readonly dateCell = viewChild<TemplateRef<GridTableCellContext<Row>>>('dateCell');
    readonly columns = computed<GridTableColumnDef<Row>[]>(() => [
        { id: 'date', header: 'Date', width: '140px', cellTemplate: this.dateCell() },
        { id: 'payee', header: 'Payee', valueAccessor: row => row.payee },
    ]);
}

describe('LibGridTableComponent selection', () => {
    let fixture: ComponentFixture<HostComponent>;
    let host: HostComponent;
    let el: HTMLElement;

    /**
     * The grid virtualises its body, so the rows only materialise after the
     * viewport has measured itself — two synchronisation rounds, not one.
     */
    const settle = async () => {
        for (let i = 0; i < 3; i++) {
            fixture.detectChanges();
            await fixture.whenStable();
        }
        fixture.detectChanges();
    };

    beforeEach(async () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        fixture = TestBed.createComponent(HostComponent);
        host = fixture.componentInstance;
        el = fixture.nativeElement as HTMLElement;
        await settle();
    });

    /** The select-all checkbox in the (non-virtualised) header table. */
    const headerCheckbox = (): HTMLInputElement => {
        const input = el.querySelector<HTMLInputElement>(
            'thead .checkbox-cell input[type="checkbox"]',
        );
        expect(input).not.toBeNull();
        return input!;
    };

    const dataRows = (): HTMLElement[] =>
        Array.from(el.querySelectorAll<HTMLElement>('tbody tr.data-row'));

    const rowFor = (id: number): HTMLElement => {
        const row = dataRows().find(r => r.getAttribute('data-row-key') === String(id));
        expect(row, `row ${id} is rendered`).toBeTruthy();
        return row!;
    };

    it('renders every row of the window', () => {
        expect(dataRows().length).toBe(ROWS.length);
    });

    describe('header checkbox', () => {
        it('check selects all selectable rows, uncheck clears them', async () => {
            const box = headerCheckbox();
            expect(box.checked).toBe(false);

            box.click();
            await settle();

            // The grouping row is not selectable, so it is not claimed.
            expect(Array.from(host.selected()).sort()).toEqual([1, 2, 3]);
            expect(headerCheckbox().checked).toBe(true);
            expect(headerCheckbox().indeterminate).toBe(false);

            headerCheckbox().click();
            await settle();

            expect(host.selected().size).toBe(0);
            expect(headerCheckbox().checked).toBe(false);
        });

        it('shows indeterminate for a partial selection and fills it on click', async () => {
            host.selected.set(new Set([2]));
            await settle();

            expect(headerCheckbox().indeterminate).toBe(true);
            expect(headerCheckbox().checked).toBe(false);

            headerCheckbox().click();
            await settle();

            expect(Array.from(host.selected()).sort()).toEqual([1, 2, 3]);
        });

        it('a row checkbox toggles only its own row, at any stage', async () => {
            const box = rowFor(2).querySelector<HTMLInputElement>('input[type="checkbox"]')!;

            box.click();
            await settle();
            expect(Array.from(host.selected())).toEqual([2]);

            // Still selected — the checkbox is exempt from two-stage.
            rowFor(2)
                .querySelector<HTMLInputElement>('input[type="checkbox"]')!
                .click();
            await settle();
            expect(host.selected().size).toBe(0);
            expect(host.pickerOpens).toEqual([]);
        });
    });

    describe('two-stage row activation', () => {
        it('the first click on an unselected row selects it and opens nothing', async () => {
            host.selected.set(new Set([3]));
            await settle();

            rowFor(2).querySelector<HTMLButtonElement>('.date-trigger')!.click();
            await settle();

            expect(Array.from(host.selected())).toEqual([2]);
            expect(host.pickerOpens).toEqual([]);
            expect(rowFor(2).getAttribute('aria-selected')).toBe('true');
            expect(rowFor(3).getAttribute('aria-selected')).toBe('false');
        });

        it('the next click on the date cell of the selected row opens the picker', async () => {
            rowFor(2).querySelector<HTMLButtonElement>('.date-trigger')!.click();
            await settle();
            expect(host.pickerOpens).toEqual([]);

            rowFor(2).querySelector<HTMLButtonElement>('.date-trigger')!.click();
            await settle();

            expect(host.pickerOpens).toEqual([2]);
            // The cell click must not have disturbed the selection.
            expect(Array.from(host.selected())).toEqual([2]);
        });

        it('parks cell controls outside the tab order until their row is selected', async () => {
            const triggerIn = (id: number) =>
                rowFor(id).querySelector<HTMLButtonElement>('.date-trigger')!;

            expect(triggerIn(2).getAttribute('tabindex')).toBe('-1');
            expect(triggerIn(3).getAttribute('tabindex')).toBe('-1');

            host.selected.set(new Set([2]));
            await settle();

            expect(triggerIn(2).hasAttribute('tabindex')).toBe(false);
            expect(triggerIn(3).getAttribute('tabindex')).toBe('-1');
        });

        it('leaves cells alone in the default immediate mode', async () => {
            host.rowActivation.set('immediate');
            await settle();

            rowFor(2).querySelector<HTMLButtonElement>('.date-trigger')!.click();
            await settle();

            // One click, both things: the row selects AND the picker opens.
            expect(host.pickerOpens).toEqual([2]);
        });
    });
});
