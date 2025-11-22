import {
    AfterContentInit,
    ChangeDetectionStrategy,
    Component,
    ContentChild,
    ContentChildren,
    QueryList,
    ViewChild,
    TrackByFunction,
    input,
    computed,
    signal,
    effect,
    inject,
    DestroyRef,
} from '@angular/core';
import { CdkTableDataSourceInput } from '@angular/cdk/table';
import {
    MatTable,
    MatTableModule,
    MatColumnDef,
    MatHeaderRowDef,
    MatRowDef,
    MatFooterRowDef,
    MatNoDataRow,
} from '@angular/material/table';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { MatSort, MatSortModule } from '@angular/material/sort';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { UxGridKeyboardDirective } from './ux-grid-keyboard.directive';
import { UxSortAnnouncer } from './ux-sort-announcer.service';
import { SortLabelMap, UxTableRole } from './types';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LibProgressBarComponent } from '../lib-progress-bar/lib-progress-bar.component';

@Component({
    selector: 'lib-table',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        MatTableModule,
        MatSortModule,
        MatPaginatorModule,
        MatProgressBarModule,
        UxGridKeyboardDirective,
        LibProgressBarComponent,
    ],
    // NOTE: Material projects <caption> correctly when it is the first child of the <table>.
    // Keep the order exactly as MatTable expects.
    template: `
        @if (loading()) {
        <lib-progress-bar
            mode="indeterminate"
            color="primary"></lib-progress-bar>
        }

        <table
            mat-table
            matSort
            [dataSource]="dataSource()"
            [trackBy]="trackBy() ?? defaultTrackBy"
            [fixedLayout]="fixedLayout()"
            [attr.role]="tableRole()"
            [attr.aria-label]="ariaLabel() ?? null"
            [attr.aria-labelledby]="ariaLabelledby() ?? null"
            [attr.aria-rowcount]="
                tableRole() !== 'table' ? ariaRowCount() : null
            "
            [attr.aria-colcount]="ariaColCount()"
            libGridKeyboard
            [enabled]="tableRole() !== 'table'">
            @if (caption()) {
            <caption>
                {{
                    caption()
                }}
            </caption>
            }

            <!-- Allow consumers to project a custom caption if they prefer -->
            <ng-content select="caption"></ng-content>

            <!-- Allow col/colgroup projection -->
            <ng-content select="colgroup, col"></ng-content>

            <!-- Column/row defs projected by the consumer -->
            <ng-content select="[matColumnDef]"></ng-content>
            <ng-content select="[matHeaderRowDef]"></ng-content>
            <ng-content select="[matRowDef]"></ng-content>
            <ng-content select="[matFooterRowDef]"></ng-content>

            <!-- Fallback header / data / footer rows (only if not projected) -->
            @if (!hasProjectedHeader()) {
            <tr mat-header-row *matHeaderRowDef="columns()"></tr>
            } @if (!hasProjectedRow()) {
            <tr mat-row *matRowDef="let row; columns: columns()"></tr>
            } @if (!hasProjectedFooter() && footerColumns()) {
            <tr mat-footer-row *matFooterRowDef="footerColumns()"></tr>
            }

            <!-- Polite no-data messaging -->
            <ng-template matNoDataRow>
                <tr class="mat-mdc-row">
                    <td
                        class="mat-mdc-cell"
                        [attr.colspan]="columns().length || 1"
                        aria-live="polite">
                        {{ emptyMessage() }}
                    </td>
                </tr>
            </ng-template>
        </table>

        @if (paginates()) {
        <mat-paginator
            [pageSizeOptions]="pageSizeOptions()"
            [showFirstLastButtons]="true"
            [attr.aria-label]="paginatorAriaLabel()">
        </mat-paginator>
        }
    `,
})
export class UxTable<T> implements AfterContentInit {
    // ——— Inputs (signals) ———
    readonly dataSource = input.required<CdkTableDataSourceInput<T>>();
    readonly columns = input.required<string[]>();
    readonly footerColumns = input<string[] | null>(null);

    readonly caption = input<string | null>(null);
    readonly ariaLabel = input<string | null>(null);
    readonly ariaLabelledby = input<string | null>(null);

    readonly tableRole = input<UxTableRole>('table'); // 'table' | 'grid' | 'treegrid'
    readonly fixedLayout = input<boolean>(false);

    readonly paginates = input<boolean>(false);
    readonly pageSizeOptions = input<number[]>([5, 10, 25, 100]);
    readonly paginatorAriaLabel = input<string>('Select page');

    readonly emptyMessage = input<string>('No data');
    readonly loading = input<boolean>(false);

    // Optional: auto sort announcements
    readonly announceSort = input<boolean>(true);
    readonly sortLabelMap = input<SortLabelMap | null>(null);

    // Optional trackBy from the consumer (default falls back to id or index)
    readonly trackBy = input<TrackByFunction<T> | null>(null);

    // ——— Query projected defs ———
    @ContentChildren(MatColumnDef) private columnDefs!: QueryList<MatColumnDef>;
    @ContentChildren(MatHeaderRowDef)
    private headerRowDefs!: QueryList<MatHeaderRowDef>;
    @ContentChildren(MatRowDef) private rowDefs!: QueryList<MatRowDef<T>>;
    @ContentChildren(MatFooterRowDef)
    private footerRowDefs!: QueryList<MatFooterRowDef>;
    @ContentChild(MatNoDataRow) private noDataRow!: MatNoDataRow;

    // ——— View children ———
    @ViewChild(MatTable, { static: true }) private table!: MatTable<T>;
    @ViewChild(MatPaginator) private paginator?: MatPaginator;
    @ViewChild(MatSort) private sort?: MatSort;

    private readonly sorter = inject(UxSortAnnouncer);
    private readonly destroyRef = inject(DestroyRef);

    // ——— Internal reactive bits ———
    protected hasProjectedHeader = signal(false);
    protected hasProjectedRow = signal(false);
    protected hasProjectedFooter = signal(false);

    readonly ariaColCount = computed(() => this.columns()?.length ?? null);
    readonly ariaRowCount = computed(() => {
        const ds = this.dataSource();
        return Array.isArray(ds) ? ds.length : null; // for Observable/DataSource, count is unknown
    });

    defaultTrackBy: TrackByFunction<T> = (i, row: any) => row?.id ?? i;

    constructor() {
        // Hook paginator/sort in constructor to have proper injection context
        effect(() => {
            const ds: any = this.table?.dataSource as any;
            if (this.paginates() && this.paginator && ds && 'paginator' in ds) {
                ds.paginator = this.paginator;
            }
            if (this.sort && ds && 'sort' in ds) {
                ds.sort = this.sort;
            }
        });
    }

    ngAfterContentInit(): void {
        // Register projected defs with the underlying MatTable
        this.columnDefs?.forEach(def => this.table.addColumnDef(def));
        this.headerRowDefs?.forEach(def => this.table.addHeaderRowDef(def));
        this.rowDefs?.forEach(def => this.table.addRowDef(def));
        if (this.noDataRow) this.table.setNoDataRow(this.noDataRow);
        this.footerRowDefs?.forEach(def => this.table.addFooterRowDef(def));

        // Track presence of projected rows/headers/footers
        const updateFlags = () => {
            this.hasProjectedHeader.set(this.headerRowDefs?.length > 0);
            this.hasProjectedRow.set(this.rowDefs?.length > 0);
            this.hasProjectedFooter.set(this.footerRowDefs?.length > 0);
        };
        updateFlags();
        this.headerRowDefs?.changes
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(updateFlags);
        this.rowDefs?.changes
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(updateFlags);
        this.footerRowDefs?.changes
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(updateFlags);

        // Announce sort changes for SR users (polite)
        if (this.sort) {
            this.sort.sortChange
                .pipe(takeUntilDestroyed(this.destroyRef))
                .subscribe(ev => {
                    if (this.announceSort()) {
                        this.sorter.announceSort(
                            ev,
                            this.sortLabelMap() ?? undefined,
                        );
                    }
                });
        }
    }
}
