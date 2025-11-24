import { Injectable, inject } from '@angular/core';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import type { Sort } from '@angular/material/sort';
import type { SortLabelMap } from './types';

@Injectable({ providedIn: 'root' })
export class UxSortAnnouncer {
    private live = inject(LiveAnnouncer);

    announceSort(change: Sort, labels?: SortLabelMap) {
        const dir =
            change.direction === 'asc'
                ? 'ascending'
                : change.direction === 'desc'
                ? 'descending'
                : 'cleared';
        const name = labels?.[change.active] ?? change.active;
        const msg = dir === 'cleared' ? `Sorting cleared` : `Sorted by ${name}, ${dir}`;
        void this.live.announce(msg);
    }
}
