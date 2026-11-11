import {
    ChangeDetectionStrategy,
    Component,
    input,
    output,
    ViewEncapsulation,
} from '@angular/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { injectOptionalTranslate } from '../../../providers/optional-translate';
import type { ColumnSortDirection, GridTableColumnDef } from './lib-grid-table.types';

/**
 * Header cell component for the grid table.
 * Renders the column header with optional sort toggle and filter button.
 * The entire header is clickable for the primary action (sort).
 */
@Component({
    selector: 'lib-grid-table-header',
    standalone: true,
    imports: [LibIconComponent],
    host: {
        class: 'lib-grid-table-header',
        '[class.sortable]': 'column().sortable',
        '[class.sorted]': 'sortDirection() !== null',
        '[attr.role]': 'column().sortable ? "button" : null',
        '[attr.tabindex]': 'column().sortable ? 0 : -1',
        '[attr.aria-label]': 'getSortAriaLabel()',
        '(click)': 'onHeaderClick($event)',
        '(keydown.enter)': 'onHeaderClick($event)',
        '(keydown.space)': 'onHeaderClick($event)',
    },
    template: `
        <span class="header-text">{{ column().header }}</span>
        @if (column().sortable) {
        <lib-icon class="sort-icon" [class.active]="sortDirection() !== null" [name]="sortDirection() === 'asc'
                    ? 'arrow_upward'
                    : sortDirection() === 'desc'
                    ? 'arrow_downward'
                    : 'unfold_more'" />
        } @if (column().filterable) {
        <button
            type="button"
            class="header-filter-button"
            [class.filtered]="isFiltered()"
            (click)="onFilterClick($event)"
            [attr.aria-label]="getFilterAriaLabel()"
            tabindex="0">
            <lib-icon [name]="isFiltered() ? 'filter_alt' : 'filter_alt_off'" />
        </button>
        }
    `,
    styles: `
        .lib-grid-table-header {
            display: flex;
            align-items: center;
            gap: 0.25rem;
            width: 100%;
            min-height: max(40px, 2.5rem);
            padding: 0.5rem 0.75rem;
            box-sizing: border-box;
            cursor: default;
            user-select: none;

            &.sortable {
                cursor: pointer;

                &:hover {
                    background: var(--ui-surface-container-highest, rgba(0, 0, 0, 0.08));
                }
            }

            &.sorted {
                font-weight: 500;
            }

            &:focus-visible {
                outline: none;
                background: var(--ui-surface-container-highest, rgba(0, 0, 0, 0.08));
            }
        }

        /*
         * Headers WRAP rather than truncate. A single nowrap line meant that
         * scaled-up text (WCAG 2.2 AA — 1.4.4 resize text, 1.4.12 text
         * spacing) or a long translation lost the column name to an ellipsis
         * with no way to read it. Two lines, then ellipsis; the <th> grows to
         * fit because a table cell's height acts as a minimum.
         */
        .header-text {
            flex: 1;
            min-width: 0;
            text-align: left;
            display: -webkit-box;
            -webkit-box-orient: vertical;
            -webkit-line-clamp: 2;
            line-clamp: 2;
            overflow: hidden;
            overflow-wrap: anywhere;
        }

        /* Glyphs as max(px, rem): they grow with the label (responsive.md) and
           hold 18px where the look rebases the root below 16px. */
        .sort-icon {
            font-size: max(18px, 1.125rem);
            width: max(18px, 1.125rem);
            height: max(18px, 1.125rem);
            opacity: 0.5;
            flex-shrink: 0;
            transition: opacity var(--ui-motion-state);

            &.active {
                opacity: 1;
            }
        }

        .header-filter-button {
            display: flex;
            align-items: center;
            justify-content: center;
            background: none;
            border: none;
            padding: 0.25rem;
            cursor: pointer;
            color: inherit;
            border-radius: 4px;
            opacity: 0.5;
            flex-shrink: 0;
            transition: opacity var(--ui-motion-state);

            &:hover,
            &:focus-visible,
            &.filtered {
                opacity: 1;
            }

            &:focus-visible {
                outline: 2px solid var(--ui-primary, #6750a4);
                outline-offset: 2px;
            }

            lib-icon {
                font-size: max(18px, 1.125rem);
                width: max(18px, 1.125rem);
                height: max(18px, 1.125rem);
            }
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
})
export class LibGridTableHeaderComponent {
    /** Column definition (uses unknown since header only needs basic column info) */
    readonly column = input.required<GridTableColumnDef<unknown>>();

    /** Current sort direction for this column */
    readonly sortDirection = input<ColumnSortDirection>(null);

    /** Whether a filter is currently active on this column */
    readonly isFiltered = input<boolean>(false);

    /** Emitted when sort direction should change */
    readonly sortChange = output<ColumnSortDirection>();

    /** Emitted when the filter button is clicked */
    readonly filterClick = output<void>();

    /**
     * Handle header click (primary action = sort).
     * Cycles through: null -> asc -> desc -> null
     */
    onHeaderClick(event: Event): void {
        event.preventDefault();
        event.stopPropagation();

        if (!this.column().sortable) return;

        const currentDirection = this.sortDirection();
        let nextDirection: ColumnSortDirection;

        if (currentDirection === null) {
            nextDirection = 'asc';
        } else if (currentDirection === 'asc') {
            nextDirection = 'desc';
        } else {
            nextDirection = null;
        }

        this.sortChange.emit(nextDirection);
    }

    /**
     * Handle filter button click (secondary action).
     */
    onFilterClick(event: MouseEvent): void {
        event.stopPropagation();
        this.filterClick.emit();
    }

    private readonly translate = injectOptionalTranslate();

    /**
     * Get the ARIA label for the sort button.
     * Uses ngx-translate when available; English string fallback otherwise.
     */
    getSortAriaLabel(): string {
        const header = this.column().header;
        const direction = this.sortDirection();

        if (this.translate) {
            const key =
                direction === null
                    ? 'a11y.sort_by'
                    : direction === 'asc'
                    ? 'a11y.sorted_ascending'
                    : 'a11y.sorted_descending';
            return this.translate.instant(key, { column: header });
        }

        if (direction === null) {
            return `Sort by ${header}`;
        } else if (direction === 'asc') {
            return `${header}, sorted ascending. Click to sort descending`;
        } else {
            return `${header}, sorted descending. Click to remove sort`;
        }
    }

    /** Get the ARIA label for the filter button. */
    getFilterAriaLabel(): string {
        const header = this.column().header;
        if (this.translate) {
            return this.translate.instant('a11y.filter_by', { column: header });
        }
        return `Filter by ${header}`;
    }
}
