import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';
import { LibGridTableComponent } from './lib-grid-table.component';
import { LibPillTreePanelComponent } from '../lib-pill-tree/lib-pill-tree-panel.component';
import type {
    GridTableColumnDef,
    GridTableHeaderActionEvent,
    GridTableSortChange,
} from './lib-grid-table.types';
import type { PillTreeNode } from '../lib-pill-tree/lib-pill-tree.types';

/**
 * Header cells as popup buttons (#1155 item 4), keyboard-operable sortable
 * headers, and the checkbox cell's single focus ring (#1155 item 3).
 */

class FakeLoader {
    getTranslation() {
        return of({});
    }
}

interface Row {
    id: number;
    date: string;
    category: string;
    payee: string;
}

const ROWS: Row[] = [
    { id: 1, date: '2026-07-21', category: 'Food', payee: 'Cloud Nine Coffee' },
    { id: 2, date: '2026-07-20', category: 'Food', payee: 'Grocery Basket' },
];

const CATEGORIES: PillTreeNode[] = [
    { value: 'food', label: 'Food' },
    { value: 'transport', label: 'Transport' },
];

@Component({
    standalone: true,
    imports: [LibGridTableComponent, LibPillTreePanelComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <button type="button" class="before-grid">Before</button>
        <lib-grid-table
            [dataSource]="rows"
            [columns]="columns"
            [rowKey]="rowKey"
            selectionMode="multi"
            [expandedHeaderId]="categoryPanel.isOpen() ? 'category' : null"
            viewportHeight="400px"
            ariaLabel="Transactions"
            (headerAction)="onHeaderAction($event)"
            (sortChange)="sorts.push($event)" />
        <lib-pill-tree-panel
            #categoryPanel
            [options]="categories"
            [searchable]="false"
            label="Category" />
    `,
})
class HostComponent {
    readonly rows = ROWS;
    readonly categories = CATEGORIES;
    readonly rowKey = (row: Row): number => row.id;
    readonly columns: GridTableColumnDef<Row>[] = [
        { id: 'date', header: 'Date', sortable: true },
        {
            id: 'category',
            header: 'Category',
            headerAction: { hasPopup: 'tree', ariaLabel: 'Category, filter' },
        },
        { id: 'payee', header: 'Payee' },
        { id: 'amount', header: 'Amount', sortable: true, filterable: true },
    ];

    readonly panel = viewChild.required<LibPillTreePanelComponent>('categoryPanel');
    readonly actions: GridTableHeaderActionEvent<Row>[] = [];
    readonly sorts: GridTableSortChange[] = [];
    /** Whether a header action should open the pill tree (off: just record it). */
    readonly openOnAction = signal(false);

    onHeaderAction(event: GridTableHeaderActionEvent<Row>): void {
        this.actions.push(event);
        if (this.openOnAction()) this.panel().openPopup({ trigger: event.anchor });
    }
}

const key = (target: EventTarget, k: string): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
};

describe('LibGridTableComponent header cells', () => {
    let fixture: ComponentFixture<HostComponent>;
    let host: HostComponent;
    let el: HTMLElement;

    const settle = async () => {
        for (let i = 0; i < 3; i++) {
            fixture.detectChanges();
            await fixture.whenStable();
        }
        fixture.detectChanges();
    };

    beforeEach(async () => {
        TestBed.configureTestingModule({
            imports: [
                HostComponent,
                TranslateModule.forRoot({
                    loader: { provide: TranslateLoader, useClass: FakeLoader },
                }),
            ],
        });
        fixture = TestBed.createComponent(HostComponent);
        host = fixture.componentInstance;
        el = fixture.nativeElement as HTMLElement;
        document.body.appendChild(el);
        await settle();
    });

    afterEach(() => {
        host.panel().closePopup(false);
        el.remove();
    });

    const headerCells = (): HTMLElement[] =>
        Array.from(el.querySelectorAll<HTMLElement>('thead th'));
    /** Header cells in column order: [select-all, Date, Category, Payee, Amount]. */
    const headerCell = (index: number): HTMLElement => headerCells()[index];
    const categoryButton = (): HTMLButtonElement =>
        headerCell(2).querySelector<HTMLButtonElement>('button.header-action-button')!;

    describe('header action', () => {
        it('renders a real button filling the th, with aria-haspopup and a name', () => {
            const button = categoryButton();
            expect(button).not.toBeNull();
            expect(button.type).toBe('button');
            expect(button.getAttribute('aria-haspopup')).toBe('tree');
            expect(button.getAttribute('aria-label')).toBe('Category, filter');
            expect(button.textContent).toContain('Category');
            // The th keeps the roving tab stop; the button is not a second one.
            expect(button.getAttribute('tabindex')).toBe('-1');
            // Plain headers are untouched.
            expect(headerCell(3).querySelector('button.header-action-button')).toBeNull();
            expect(headerCell(3).querySelector('lib-grid-table-header')).not.toBeNull();
        });

        it('binds aria-expanded to expandedHeaderId', async () => {
            expect(categoryButton().getAttribute('aria-expanded')).toBe('false');

            host.openOnAction.set(true);
            categoryButton().click();
            await settle();
            expect(categoryButton().getAttribute('aria-expanded')).toBe('true');

            host.panel().closePopup(false);
            await settle();
            expect(categoryButton().getAttribute('aria-expanded')).toBe('false');
        });

        it('emits { column, anchor } on click', () => {
            categoryButton().click();

            expect(host.actions.length).toBe(1);
            expect(host.actions[0].column.id).toBe('category');
            expect(host.actions[0].anchor).toBe(categoryButton());
        });

        it('takes focus from grid navigation and emits once on Enter and on Space', () => {
            // Arrow from the Date header onto the Category header.
            headerCell(1).focus();
            key(headerCell(1), 'ArrowRight');
            expect(document.activeElement).toBe(categoryButton());
            expect(headerCell(2).getAttribute('tabindex')).toBe('0');

            const enter = key(categoryButton(), 'Enter');
            expect(enter.defaultPrevented).toBe(true);
            expect(host.actions.length).toBe(1);

            const space = key(categoryButton(), ' ');
            expect(space.defaultPrevented).toBe(true);
            expect(host.actions.length).toBe(2);
            expect(host.actions.every(a => a.anchor === categoryButton())).toBe(true);
        });

        it('Shift+Tab from the data returns to the header widget, not a bare th', () => {
            // Visit the Category header, then move into the data.
            categoryButton().focus();
            const dataCell = el.querySelector<HTMLElement>('tbody tr td[tabindex]')!;
            dataCell.focus();

            dataCell.dispatchEvent(
                new KeyboardEvent('keydown', {
                    key: 'Tab',
                    shiftKey: true,
                    bubbles: true,
                    cancelable: true,
                }),
            );
            expect(document.activeElement).toBe(categoryButton());
            expect(headerCell(2).getAttribute('tabindex')).toBe('0');
        });

        it('does not steal arrow keys while its popup is expanded', async () => {
            host.openOnAction.set(true);
            headerCell(2).focus();
            categoryButton().click();
            await settle();
            expect(categoryButton().getAttribute('aria-expanded')).toBe('true');

            // Focus still (or back) on the trigger while the popup is up.
            categoryButton().focus();
            const arrow = key(categoryButton(), 'ArrowRight');

            expect(arrow.defaultPrevented).toBe(false);
            expect(document.activeElement).toBe(categoryButton());
            expect(headerCell(3).getAttribute('tabindex')).toBe('-1');
        });

        it('gets focus back when the popup closes, and keeps the header tab stop', async () => {
            host.openOnAction.set(true);
            headerCell(1).focus();
            key(headerCell(1), 'ArrowRight');
            key(categoryButton(), 'Enter');
            await settle();
            expect(host.panel().isOpen()).toBe(true);

            // Move focus into the popup, as its initial focus does.
            const item = document.querySelector<HTMLElement>(
                '.lib-pill-tree-overlay [role="treeitem"]',
            );
            expect(item).not.toBeNull();
            item!.focus();
            expect(document.activeElement).toBe(item);

            host.panel().closePopup();
            await settle();

            expect(host.panel().isOpen()).toBe(false);
            expect(document.activeElement).toBe(categoryButton());
            // Not redirected to the first header cell as a "Tab from outside".
            expect(headerCell(2).getAttribute('tabindex')).toBe('0');
            expect(headerCell(0).getAttribute('tabindex')).toBe('-1');
        });

        it('keeps focus handed back from a popup that stays in the document', () => {
            // A popup whose focused element survives its close (not portaled
            // away) hands focus back with a non-null relatedTarget outside the
            // grid — which must not read as "Tab from outside" and be
            // redirected to the first header cell.
            const outside = el.querySelector<HTMLElement>('.before-grid')!;
            outside.focus();

            categoryButton().focus();

            expect(document.activeElement).toBe(categoryButton());
            expect(headerCell(2).getAttribute('tabindex')).toBe('0');
        });
    });

    describe('sortable headers', () => {
        it('sort from Enter and Space while the grid focuses the th, with aria-sort', async () => {
            const dateTh = headerCell(1);
            expect(dateTh.getAttribute('aria-sort')).toBe('none');

            dateTh.focus();
            const enter = key(dateTh, 'Enter');
            await settle();
            expect(enter.defaultPrevented).toBe(true);
            expect(host.sorts).toEqual([{ active: 'date', direction: 'asc' }]);
            expect(dateTh.getAttribute('aria-sort')).toBe('ascending');

            key(dateTh, ' ');
            await settle();
            expect(host.sorts.at(-1)).toEqual({ active: 'date', direction: 'desc' });
            expect(dateTh.getAttribute('aria-sort')).toBe('descending');
        });

        // LIB-26: sort and filter used to be a role="button" host wrapping
        // the filter <button> (axe nested-interactive).
        describe('sortable + filterable (LIB-26)', () => {
            const amountTh = () => headerCell(4);
            const amountSort = () =>
                amountTh().querySelector<HTMLButtonElement>('button.header-sort-button')!;
            const amountFilter = () =>
                amountTh().querySelector<HTMLButtonElement>('button.header-filter-button')!;

            it('renders sort and filter as sibling buttons with nothing interactive nested', () => {
                const header = amountTh().querySelector<HTMLElement>('lib-grid-table-header')!;
                expect(header.hasAttribute('role')).toBe(false);
                expect(header.hasAttribute('tabindex')).toBe(false);
                expect(amountSort().parentElement).toBe(header);
                expect(amountFilter().parentElement).toBe(header);
                expect(el.querySelector('thead [role="button"]')).toBeNull();
                expect(el.querySelector('thead button button')).toBeNull();
                expect(amountTh().getAttribute('aria-sort')).toBe('none');
            });

            it('takes focus from grid navigation and sorts once on Enter and once on Space', async () => {
                headerCell(3).focus();
                key(headerCell(3), 'ArrowRight');
                expect(document.activeElement).toBe(amountSort());
                expect(amountTh().getAttribute('tabindex')).toBe('0');

                const enter = key(amountSort(), 'Enter');
                await settle();
                expect(enter.defaultPrevented).toBe(true);
                expect(host.sorts).toEqual([{ active: 'amount', direction: 'asc' }]);
                expect(amountTh().getAttribute('aria-sort')).toBe('ascending');

                const space = key(amountSort(), ' ');
                await settle();
                expect(space.defaultPrevented).toBe(true);
                expect(host.sorts.at(-1)).toEqual({ active: 'amount', direction: 'desc' });
                expect(host.sorts.length).toBe(2);
            });

            it('Enter on the focused filter button activates the filter, not the sort', () => {
                let filterClicks = 0;
                amountFilter().addEventListener('click', () => filterClicks++);
                amountFilter().focus();

                const enter = key(amountFilter(), 'Enter');
                expect(enter.defaultPrevented).toBe(true);
                expect(filterClicks).toBe(1);
                expect(host.sorts).toEqual([]);
            });

            it('keeps focus on a header button pressed while focus was outside the grid', () => {
                el.querySelector<HTMLElement>('.before-grid')!.focus();

                // What a pointer press does: focus lands on the button first.
                amountSort().focus();

                // Not redirected to the first header cell as a "Tab from outside".
                expect(document.activeElement).toBe(amountSort());
                expect(amountTh().getAttribute('tabindex')).toBe('0');
                expect(headerCell(0).getAttribute('tabindex')).toBe('-1');
            });
        });

        it('puts aria-sort only on sortable columns', () => {
            expect(headerCell(0).hasAttribute('aria-sort')).toBe(false);
            expect(headerCell(2).hasAttribute('aria-sort')).toBe(false);
            expect(headerCell(3).hasAttribute('aria-sort')).toBe(false);
        });

        it('exposes the header row as row 1 of the grid', () => {
            const row = el.querySelector<HTMLElement>('thead tr')!;
            const grid = el.querySelector<HTMLElement>('table[role="grid"]')!;
            expect(row.getAttribute('role')).toBe('row');
            expect(row.getAttribute('aria-rowindex')).toBe('1');
            expect(headerCells().every(th => th.getAttribute('role') === 'columnheader')).toBe(
                true,
            );
            const owned = grid.getAttribute('aria-owns')!.split(' ');
            expect(owned[0]).toBe(row.id);
            expect(owned[1]).toBe(grid.querySelector('tbody')!.id);
        });
    });

    describe('checkbox cell', () => {
        const css = () =>
            Array.from(document.querySelectorAll('style'))
                .map(style => style.textContent)
                .join('\n');

        it('draws no ring on the checkbox wrapper, leaving lib-checkbox its own', () => {
            expect(css()).not.toMatch(/lib-checkbox:focus-within/);
            // lib-checkbox's own ≥2px ring on the box is what shows.
            expect(css()).toMatch(
                /\.lib-checkbox__native:focus-visible\s*\+\s*\.lib-checkbox__box\s*\{[^}]*outline:\s*2px solid/,
            );
        });

        it('centers the checkbox in both td and th', () => {
            const styles = css();
            for (const scope of [
                /td\.checkbox-cell lib-checkbox/,
                /th\.checkbox-cell > lib-checkbox/,
            ]) {
                const rule = new RegExp(`${scope.source}\\s*\\{([^}]*)\\}`).exec(styles);
                expect(rule, scope.source).not.toBeNull();
                expect(rule![1]).toMatch(/justify-content:\s*center/);
                expect(rule![1]).toMatch(/width:\s*100%/);
            }
            // The label's gap before its (empty) text slot pushed the box off center.
            expect(styles).toMatch(
                /td\.checkbox-cell lib-checkbox \.lib-checkbox__label\s*\{[^}]*gap:\s*0/,
            );
            expect(styles).toMatch(
                /th\.checkbox-cell > lib-checkbox \.lib-checkbox__label\s*\{[^}]*gap:\s*0/,
            );
        });

        it('hands focus straight to the checkbox; the td is not a focus target', () => {
            const payee = el.querySelector<HTMLElement>('tbody tr td[tabindex]')!;
            const td = el.querySelector<HTMLElement>('tbody tr td.checkbox-cell')!;
            expect(td.hasAttribute('tabindex')).toBe(false);

            payee.focus();
            key(payee, 'Home');
            expect(document.activeElement).toBe(td.querySelector('input[type="checkbox"]'));
        });
    });
});
