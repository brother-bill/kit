import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    type CellEditPanelHandle,
    focusIsUnclaimed,
    LibCellEditPanelRegistry,
} from './lib-cell-edit-panel-registry.service';

/**
 * One cell editor open at a time, and one rule for closing it: another editor
 * opening, a press outside it, or the grid's selection moving on all dismiss
 * it — discarding the unsaved edit, as Escape does.
 */
describe('LibCellEditPanelRegistry', () => {
    let registry: LibCellEditPanelRegistry;
    const cleanup: HTMLElement[] = [];

    /** A cell (the origin) and a detached-from-it panel, like an overlay. */
    function editor(opts: { busy?: boolean; focusOut?: boolean } = {}) {
        const cell = document.createElement('button');
        const panel = document.createElement('div');
        panel.appendChild(document.createElement('input'));
        document.body.append(cell, panel);
        cleanup.push(cell, panel);
        const dismiss = vi.fn<() => void>();
        const handle: CellEditPanelHandle & { dismiss: typeof dismiss } = {
            originElement: () => cell,
            contains: node => cell.contains(node) || panel.contains(node),
            dismiss,
            isBusy: () => opts.busy ?? false,
            closeOnFocusOut: () => opts.focusOut ?? false,
        };
        return { cell, panel, handle };
    }

    const press = (target: Element) =>
        target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

    beforeEach(() => {
        registry = TestBed.inject(LibCellEditPanelRegistry);
    });

    afterEach(() => {
        const active = registry.active;
        if (active) registry.closed(active);
        cleanup.splice(0).forEach(el => el.remove());
    });

    it('opening a second editor dismisses the first', () => {
        const a = editor();
        const b = editor();

        registry.opened(a.handle);
        registry.opened(b.handle);

        expect(a.handle.dismiss).toHaveBeenCalledTimes(1);
        expect(b.handle.dismiss).not.toHaveBeenCalled();
        expect(registry.active).toBe(b.handle);
    });

    it('a stale close from the replaced editor does not unregister the new one', () => {
        const a = editor();
        const b = editor();
        registry.opened(a.handle);
        registry.opened(b.handle);

        registry.closed(a.handle);

        expect(registry.active).toBe(b.handle);
    });

    it('a press outside the editor dismisses it — pointerdown, which a grid cannot cancel away', () => {
        const a = editor();
        const elsewhere = document.createElement('td');
        document.body.appendChild(elsewhere);
        cleanup.push(elsewhere);
        registry.opened(a.handle);

        // What a two-stage grid does to the press on an unselected row.
        elsewhere.addEventListener('pointerdown', e => e.preventDefault());
        press(elsewhere);

        expect(a.handle.dismiss).toHaveBeenCalledTimes(1);
        expect(registry.active).toBeNull();
    });

    it('a press inside the cell or its panel leaves the editor open', () => {
        const a = editor();
        registry.opened(a.handle);

        press(a.cell);
        press(a.panel.querySelector('input')!);

        expect(a.handle.dismiss).not.toHaveBeenCalled();
        expect(registry.active).toBe(a.handle);
    });

    it('a save in flight holds the editor open', () => {
        const a = editor({ busy: true });
        registry.opened(a.handle);

        press(document.body);
        registry.dismiss();

        expect(a.handle.dismiss).not.toHaveBeenCalled();
    });

    it('dismissIf closes only when the predicate holds for the origin cell', () => {
        const a = editor();
        registry.opened(a.handle);

        registry.dismissIf(origin => origin !== a.cell);
        expect(a.handle.dismiss).not.toHaveBeenCalled();

        registry.dismissIf(origin => origin === a.cell);
        expect(a.handle.dismiss).toHaveBeenCalledTimes(1);
    });

    it('stops listening once nothing is open', () => {
        const a = editor();
        registry.opened(a.handle);
        registry.closed(a.handle);

        press(document.body);

        expect(a.handle.dismiss).not.toHaveBeenCalled();
    });

    describe('focusIsUnclaimed', () => {
        it('is true while focus is in the cell or nowhere, false once another control holds it', () => {
            const a = editor();
            const other = document.createElement('button');
            document.body.appendChild(other);
            cleanup.push(other);

            (document.activeElement as HTMLElement | null)?.blur();
            expect(focusIsUnclaimed(a.cell)).toBe(true);

            a.cell.focus();
            expect(focusIsUnclaimed(a.cell)).toBe(true);

            other.focus();
            expect(focusIsUnclaimed(a.cell)).toBe(false);
        });
    });
});
