import { TestBed } from '@angular/core/testing';
import { Component, signal, type WritableSignal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { TranslateModule, TranslateLoader, TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { LibGridTableHeaderComponent } from './lib-grid-table-header.component';
import type { ColumnSortDirection, GridTableColumnDef } from './lib-grid-table.types';

class FakeLoader {
    getTranslation() {
        return of({
            a11y: {
                sort_by: 'Sort by {{column}} (translated)',
                sorted_ascending: '{{column}} sorted ascending (translated)',
                sorted_descending: '{{column}} sorted descending (translated)',
                filter_by: 'Filter by {{column}} (translated)',
            },
        });
    }
}

const buildColumn = (
    overrides: Partial<GridTableColumnDef<unknown>> = {},
): GridTableColumnDef<unknown> => ({
    id: 'name',
    header: 'Name',
    sortable: true,
    filterable: true,
    ...overrides,
});

@Component({
    standalone: true,
    imports: [LibGridTableHeaderComponent],
    template: `
        <lib-grid-table-header
            [column]="column()"
            [sortDirection]="sortDirection()"
            [isFiltered]="isFiltered()"
            (sortChange)="onSort($event)"
            (filterClick)="onFilter()" />
    `,
})
class HostComponent {
    column: WritableSignal<GridTableColumnDef<unknown>> = signal(buildColumn());
    sortDirection: WritableSignal<ColumnSortDirection> = signal<ColumnSortDirection>(null);
    isFiltered = signal(false);
    sortEvents: ColumnSortDirection[] = [];
    filterClicks = 0;
    onSort(d: ColumnSortDirection) {
        this.sortEvents.push(d);
    }
    onFilter() {
        this.filterClicks++;
    }
}

// TranslateService is providedIn: 'root', so `inject(TranslateService, { optional: true })`
// always resolves to a real instance unless we explicitly null it out. The component supports
// a null translate (English fallback), so we override the provider to null for that test path.
const setupNoTranslate = () =>
    TestBed.configureTestingModule({
        imports: [HostComponent],
        providers: [{ provide: TranslateService, useValue: null }],
    });

const sortButton = (root: HTMLElement): HTMLButtonElement =>
    root.querySelector<HTMLButtonElement>('button.header-sort-button')!;

describe('LibGridTableHeaderComponent', () => {
    describe('without TranslateService (English fallback)', () => {
        it('cycles sort direction null -> asc -> desc -> null on sort button click', () => {
            setupNoTranslate();
            const fixture = TestBed.createComponent(HostComponent);
            fixture.detectChanges();

            const headerEl = sortButton(fixture.nativeElement);

            // Click 1: null -> asc
            headerEl.click();
            fixture.detectChanges();
            expect(fixture.componentInstance.sortEvents.at(-1)).toBe('asc');

            // Reflect parent state into the input so component sees the new direction
            fixture.componentInstance.sortDirection.set('asc');
            fixture.detectChanges();

            // Click 2: asc -> desc
            headerEl.click();
            fixture.detectChanges();
            expect(fixture.componentInstance.sortEvents.at(-1)).toBe('desc');

            fixture.componentInstance.sortDirection.set('desc');
            fixture.detectChanges();

            // Click 3: desc -> null
            headerEl.click();
            fixture.detectChanges();
            expect(fixture.componentInstance.sortEvents.at(-1)).toBeNull();
        });

        it('renders no sort button and emits no sortChange when the column is not sortable', () => {
            setupNoTranslate();
            const fixture = TestBed.createComponent(HostComponent);
            fixture.componentInstance.column.set(buildColumn({ sortable: false }));
            fixture.detectChanges();

            const headerEl = fixture.nativeElement.querySelector(
                'lib-grid-table-header',
            ) as HTMLElement;
            expect(sortButton(fixture.nativeElement)).toBeNull();
            expect(headerEl.querySelector('.header-text')!.textContent!.trim()).toBe('Name');
            headerEl.click();
            fixture.detectChanges();
            expect(fixture.componentInstance.sortEvents).toEqual([]);
        });

        // LIB-26: the host used to be role="button" (tabindex 0) wrapping
        // the filter <button> — axe nested-interactive on every sortable +
        // filterable column.
        it('renders sort and filter as sibling buttons, with no interactive host', () => {
            setupNoTranslate();
            const fixture = TestBed.createComponent(HostComponent);
            fixture.detectChanges();

            const headerEl = fixture.nativeElement.querySelector(
                'lib-grid-table-header',
            ) as HTMLElement;
            expect(headerEl.hasAttribute('role')).toBe(false);
            expect(headerEl.hasAttribute('tabindex')).toBe(false);
            expect(headerEl.hasAttribute('aria-label')).toBe(false);

            const buttons = Array.from(headerEl.querySelectorAll('button'));
            expect(buttons.map(b => b.className.split(' ')[0])).toEqual([
                'header-sort-button',
                'header-filter-button',
            ]);
            for (const button of buttons) {
                expect(button.getAttribute('type')).toBe('button');
                expect(button.parentElement).toBe(headerEl);
                // No interactive element nested inside another.
                expect(
                    button.querySelector('button, [role="button"], [tabindex]:not(lib-icon)'),
                ).toBeNull();
                // The th holds the grid's roving tab stop and hands focus over.
                expect(button.getAttribute('tabindex')).toBe('-1');
            }
            expect(sortButton(headerEl).querySelector('.header-text')!.textContent!.trim()).toBe(
                'Name',
            );
        });

        it('draws a 2px focus ring on the sort and filter buttons, not a hover tint', () => {
            setupNoTranslate();
            const fixture = TestBed.createComponent(HostComponent);
            fixture.detectChanges();

            const css = Array.from(document.querySelectorAll('style'))
                .map(style => style.textContent)
                .join('\n')
                .replace(/\s+/g, ' ');
            for (const scope of ['header-sort-button', 'header-filter-button']) {
                const block = new RegExp(`\\.${scope}:focus-visible ?\\{([^}]*)\\}`).exec(css);
                expect(block, scope).not.toBeNull();
                expect(block![1]).toMatch(
                    /outline: ?var\(--lib-focus-ring-width, ?2px\) solid var\(--lib-focus-ring-color, ?var\(--ui-primary/,
                );
                expect(block![1]).not.toMatch(/outline: ?none/);
                expect(block![1]).not.toMatch(/background/);
            }
            // The header host no longer swallows the outline for a tint.
            expect(css).not.toMatch(/\.lib-grid-table-header:focus-visible/);
        });

        it('clicking the filter button emits filterClick and does NOT trigger a sort', () => {
            setupNoTranslate();
            const fixture = TestBed.createComponent(HostComponent);
            fixture.detectChanges();

            const filterBtn = fixture.nativeElement.querySelector(
                'button.header-filter-button',
            ) as HTMLButtonElement;
            expect(filterBtn).not.toBeNull();
            filterBtn.click();
            fixture.detectChanges();
            expect(fixture.componentInstance.filterClicks).toBe(1);
            // The button stops propagation so sort should not be triggered
            expect(fixture.componentInstance.sortEvents).toEqual([]);
        });

        it('uses an English aria-label fallback for sort and filter when no TranslateService is present', () => {
            setupNoTranslate();
            const fixture = TestBed.createComponent(HostComponent);
            fixture.detectChanges();

            const headerEl = sortButton(fixture.nativeElement);
            expect(headerEl.getAttribute('aria-label')).toBe('Sort by Name');

            const filterBtn = fixture.nativeElement.querySelector(
                'button.header-filter-button',
            ) as HTMLButtonElement;
            expect(filterBtn.getAttribute('aria-label')).toBe('Filter by Name');

            // After sort flips to asc, the aria-label should reflect that.
            fixture.componentInstance.sortDirection.set('asc');
            fixture.detectChanges();
            expect(headerEl.getAttribute('aria-label')).toBe(
                'Name, sorted ascending. Click to sort descending',
            );
        });
    });

    describe('with TranslateService', () => {
        it('uses the translated aria-label for sort and filter', () => {
            TestBed.configureTestingModule({
                imports: [
                    HostComponent,
                    TranslateModule.forRoot({
                        loader: { provide: TranslateLoader, useClass: FakeLoader },
                    }),
                ],
            });
            // ngx-translate's instant() returns the raw key unless a language is loaded.
            const ts = TestBed.inject(TranslateService);
            ts.use('en');
            const fixture = TestBed.createComponent(HostComponent);
            fixture.detectChanges();

            const headerEl = sortButton(fixture.nativeElement);
            expect(headerEl.getAttribute('aria-label')).toBe('Sort by Name (translated)');

            const filterBtn = fixture.nativeElement.querySelector(
                'button.header-filter-button',
            ) as HTMLButtonElement;
            expect(filterBtn.getAttribute('aria-label')).toBe('Filter by Name (translated)');
        });
    });
});
