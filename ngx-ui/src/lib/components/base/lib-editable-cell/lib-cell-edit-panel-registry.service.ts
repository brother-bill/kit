import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';

/**
 * What the registry needs from an open cell editor. `LibCellEditPanelComponent`
 * implements it; so does `lib-date-cell` while its picker is open.
 */
export interface CellEditPanelHandle {
    /** The cell the editor belongs to — the element the editor is anchored to. */
    originElement(): HTMLElement | null;
    /** Whether a node is part of the editor: its panel or its cell. */
    contains(node: Node): boolean;
    /**
     * Close the editor and discard any unsaved edit — the same outcome as
     * Escape, Cancel or a Tab-out.
     */
    dismiss(): void;
    /** A save in flight holds the editor open; nothing dismisses it until it lands. */
    isBusy?(): boolean;
    /** Close when focus moves outside the editor (backdrop panels only). */
    closeOnFocusOut?(): boolean;
    /** Called after an outside press dismissed the editor. */
    afterOutsidePress?(target: HTMLElement): void;
}

/**
 * The one place that knows which cell editor is open.
 *
 * Every editable cell used to install its own document listeners while its
 * panel was open, and they raced: the payee panel listened for `mousedown`,
 * which a grid in two-stage mode suppresses by cancelling `pointerdown` — so
 * clicking another row selected it and left the old panel hanging open. Now
 * there is one editor at a time and one set of listeners for it:
 *
 * - opening an editor closes the one that was open;
 * - a `pointerdown` outside the open editor closes it — `pointerdown` fires
 *   for mouse, pen and touch, and nothing upstream can cancel it away;
 * - `lib-grid-table` calls {@link dismissIf} when its selection changes and
 *   {@link dismiss} when keyboard navigation moves to another cell.
 *
 * Dismissal always discards the unsaved edit (Escape semantics).
 */
@Injectable({ providedIn: 'root' })
export class LibCellEditPanelRegistry {
    private readonly document = inject(DOCUMENT);

    private activeHandle: CellEditPanelHandle | null = null;
    private removeListeners: (() => void) | null = null;

    /** The open editor, if any. */
    get active(): CellEditPanelHandle | null {
        return this.activeHandle;
    }

    /** Record an editor as open, closing whichever one was open before. */
    opened(handle: CellEditPanelHandle): void {
        if (this.activeHandle === handle) return;
        const previous = this.activeHandle;
        this.activeHandle = handle;
        previous?.dismiss();
        this.listen();
    }

    /** Record an editor as closed. A stale handle (already replaced) is ignored. */
    closed(handle: CellEditPanelHandle): void {
        if (this.activeHandle !== handle) return;
        this.activeHandle = null;
        this.unlisten();
    }

    /** Close the open editor, discarding its unsaved edit. */
    dismiss(): void {
        const handle = this.activeHandle;
        if (!handle || handle.isBusy?.()) return;
        this.closed(handle);
        handle.dismiss();
    }

    /** Close the open editor when `predicate` holds for its origin cell. */
    dismissIf(predicate: (origin: HTMLElement) => boolean): void {
        const origin = this.activeHandle?.originElement();
        if (origin && predicate(origin)) this.dismiss();
    }

    private listen(): void {
        if (this.removeListeners) return;
        const doc = this.document;

        const onPointerDown = (event: PointerEvent): void => {
            const handle = this.activeHandle;
            const target = event.target as HTMLElement | null;
            if (!handle || !target || handle.contains(target)) return;
            if (handle.isBusy?.()) return;
            this.dismiss();
            handle.afterOutsidePress?.(target);
        };

        const onFocusIn = (): void => {
            const handle = this.activeHandle;
            if (!handle?.closeOnFocusOut?.()) return;
            // Let focus settle on its new element before judging where it is.
            setTimeout(() => {
                const active = doc.activeElement;
                if (this.activeHandle !== handle || !active) return;
                if (!handle.contains(active)) this.dismiss();
            }, 0);
        };

        doc.addEventListener('pointerdown', onPointerDown, { capture: true });
        doc.addEventListener('focusin', onFocusIn, { capture: true });
        this.removeListeners = () => {
            doc.removeEventListener('pointerdown', onPointerDown, { capture: true });
            doc.removeEventListener('focusin', onFocusIn, { capture: true });
        };
    }

    private unlisten(): void {
        this.removeListeners?.();
        this.removeListeners = null;
    }
}

/**
 * Whether a closing cell editor may take focus back to its cell: nothing
 * holds focus, or it is still in the cell, or in an overlay that is going
 * away with the editor. Focus that a press on another row or cell has moved
 * there stays there.
 */
export function focusIsUnclaimed(cell: HTMLElement): boolean {
    const doc = cell.ownerDocument;
    const active = doc.activeElement;
    return (
        !active ||
        active === doc.body ||
        !active.isConnected ||
        cell.contains(active) ||
        active.closest('.cdk-overlay-container') !== null
    );
}
