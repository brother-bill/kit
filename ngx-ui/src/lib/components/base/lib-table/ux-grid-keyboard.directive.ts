import { Directive, ElementRef, input, inject } from '@angular/core';

@Directive({
    selector: '[libGridKeyboard]',
    host: { '(keydown)': 'onKeydown($event)' },
})
export class UxGridKeyboardDirective {
    readonly enabled = input<boolean>(false);
    private host = inject(ElementRef<HTMLElement>).nativeElement;

    onKeydown(e: KeyboardEvent) {
        if (!this.enabled()) return;

        // Don't hijack keystrokes in editable fields
        const t = e.target as HTMLElement;
        const isText = (el: Element | null) =>
            !!el &&
            (el instanceof HTMLInputElement ||
                el instanceof HTMLTextAreaElement ||
                el.getAttribute('contenteditable') === 'true');
        if (isText(t)) return;

        const rowEl = t.closest('tr.mat-mdc-row') as HTMLElement | null;
        if (!rowEl) return;

        const getFocusable = (container: Element) =>
            Array.from(
                container.querySelectorAll<HTMLElement>(
                    'button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])',
                ),
            ).filter(el => !el.hasAttribute('disabled'));

        const moveWithinRow = (
            row: Element,
            ref: HTMLElement,
            delta: number,
        ) => {
            const items = getFocusable(row);
            const i = items.indexOf(ref);
            const next = items[i + delta];
            next?.focus();
        };

        const focusSameColOnRow = (row: Element, colIndexHint: number) => {
            const cells = Array.from(
                row.querySelectorAll<HTMLElement>('td,th'),
            );
            const targetCell =
                cells[colIndexHint] ?? cells[cells.length - 1] ?? cells[0];
            const items = getFocusable(targetCell);
            (items[0] ?? getFocusable(row)[0])?.focus();
        };

        if (e.key === 'ArrowLeft') {
            moveWithinRow(rowEl, t, -1);
            e.preventDefault();
        } else if (e.key === 'ArrowRight') {
            moveWithinRow(rowEl, t, +1);
            e.preventDefault();
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            const tbody = this.host.querySelector('tbody') ?? this.host;
            const rows = Array.from(tbody.querySelectorAll('tr.mat-mdc-row'));
            const rIndex = rows.indexOf(rowEl);
            const nextRow: any =
                rows[e.key === 'ArrowDown' ? rIndex + 1 : rIndex - 1];
            if (nextRow) {
                const cellIndex = Array.from(
                    rowEl.querySelectorAll<HTMLElement>('td,th'),
                ).findIndex(c => c.contains(t));
                focusSameColOnRow(nextRow, Math.max(0, cellIndex));
                e.preventDefault();
            }
        }
    }
}
