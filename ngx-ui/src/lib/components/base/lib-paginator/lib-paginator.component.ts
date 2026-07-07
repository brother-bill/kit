import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
    computed,
    input,
    linkedSignal,
    numberAttribute,
    output,
} from '@angular/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';

/** Emitted on page change. */
export interface LibPageEvent {
    pageIndex: number;
    previousPageIndex: number;
    pageSize: number;
    length: number;
}

/**
 * Paginator — page-size select + range label + prev/next.
 * `--ui-*` themed, native `<select>` for the size (keyboard + AT for free).
 *
 * @example
 * ```html
 * <lib-paginator [length]="total()" [pageSize]="limit()" [pageIndex]="pageIndex()"
 *   [pageSizeOptions]="[25,50,100]" (page)="onPage($event)" aria-label="…" />
 * ```
 */
@Component({
    selector: 'lib-paginator',
    standalone: true,
    exportAs: 'libPaginator',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [LibIconComponent],
    template: `
        <div class="lib-paginator" [attr.aria-label]="ariaLabel() || null" role="group">
            @if (pageSizeOptions().length > 1) {
                <label class="lib-paginator__size">
                    <span class="lib-paginator__size-label">{{ itemsPerPageLabel() }}</span>
                    <select
                        class="lib-paginator__size-select"
                        [value]="pageSize()"
                        (change)="onSizeChange($event)">
                        @for (opt of pageSizeOptions(); track opt) {
                            <option [value]="opt">{{ opt }}</option>
                        }
                    </select>
                </label>
            }
            <span class="lib-paginator__range">{{ rangeLabel() }}</span>
            <button
                type="button"
                class="lib-paginator__nav"
                [attr.aria-label]="previousPageLabel()"
                [disabled]="pageIndex() === 0"
                (click)="prev()">
                <lib-icon name="chevron_left" />
            </button>
            <button
                type="button"
                class="lib-paginator__nav"
                [attr.aria-label]="nextPageLabel()"
                [disabled]="pageIndex() >= lastPageIndex()"
                (click)="next()">
                <lib-icon name="chevron_right" />
            </button>
        </div>
    `,
    styleUrl: './lib-paginator.component.scss',
    host: { class: 'lib-paginator-host' },
})
export class LibPaginatorComponent {
    readonly length = input(0, { transform: numberAttribute });
    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
    readonly pageSizeInput = input(50, { transform: numberAttribute, alias: 'pageSize' });
    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
    readonly pageIndexInput = input(0, { transform: numberAttribute, alias: 'pageIndex' });
    readonly pageSizeOptions = input<number[]>([]);
    readonly ariaLabel = input<string>('', { alias: 'aria-label' });
    readonly itemsPerPageLabel = input<string>('Items per page');
    readonly nextPageLabel = input<string>('Next page');
    readonly previousPageLabel = input<string>('Previous page');

    readonly page = output<LibPageEvent>();

    // Local mirrors so internal navigation works even without two-way binding.
    protected readonly pageSize = linkedSignal(() => this.pageSizeInput());
    protected readonly pageIndex = linkedSignal(() => this.pageIndexInput());

    protected readonly lastPageIndex = computed(() =>
        Math.max(0, Math.ceil(this.length() / this.pageSize()) - 1),
    );

    protected readonly rangeLabel = computed(() => {
        const length = this.length();
        const size = this.pageSize();
        if (length === 0 || size === 0) return `0 of ${length}`;
        const start = this.pageIndex() * size;
        const end = Math.min(start + size, length);
        return `${start + 1} – ${end} of ${length}`;
    });

    protected onSizeChange(event: Event): void {
        const newSize = Number((event.target as HTMLSelectElement).value);
        // Keep the first visible row stable across size changes.
        const firstRow = this.pageIndex() * this.pageSize();
        const previousPageIndex = this.pageIndex();
        this.pageSize.set(newSize);
        this.pageIndex.set(Math.floor(firstRow / newSize));
        this.emit(previousPageIndex);
    }

    protected prev(): void {
        if (this.pageIndex() === 0) return;
        const previousPageIndex = this.pageIndex();
        this.pageIndex.set(previousPageIndex - 1);
        this.emit(previousPageIndex);
    }

    protected next(): void {
        if (this.pageIndex() >= this.lastPageIndex()) return;
        const previousPageIndex = this.pageIndex();
        this.pageIndex.set(previousPageIndex + 1);
        this.emit(previousPageIndex);
    }

    private emit(previousPageIndex: number): void {
        this.page.emit({
            pageIndex: this.pageIndex(),
            previousPageIndex,
            pageSize: this.pageSize(),
            length: this.length(),
        });
    }
}
