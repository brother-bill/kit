import { describe, it, expect, beforeEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { LibGridTableSelectionService } from './lib-grid-table-selection.service';

interface Row {
    id: number;
    name: string;
}

const data: Row[] = [
    { id: 1, name: 'a' },
    { id: 2, name: 'b' },
    { id: 3, name: 'c' },
    { id: 4, name: 'd' },
    { id: 5, name: 'e' },
];

const rowKey = (r: Row) => r.id;

describe('LibGridTableSelectionService', () => {
    let svc: LibGridTableSelectionService<Row>;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [LibGridTableSelectionService],
        });
        svc = TestBed.inject(LibGridTableSelectionService) as LibGridTableSelectionService<Row>;
    });

    describe('mode = none', () => {
        it('select() is a no-op', () => {
            svc.configure('none', rowKey, data);
            svc.select(1);
            expect(svc.selectedKeys().size).toBe(0);
        });
    });

    describe('mode = single', () => {
        beforeEach(() => svc.configure('single', rowKey, data));

        it('select replaces the previous selection', () => {
            svc.select(1);
            svc.select(2);
            expect(Array.from(svc.selectedKeys())).toEqual([2]);
        });

        it('toggle deselects when already selected, selects when not', () => {
            svc.toggle(1);
            expect(svc.isSelected(1)).toBe(true);
            svc.toggle(1);
            expect(svc.isSelected(1)).toBe(false);
        });
    });

    describe('mode = multi', () => {
        beforeEach(() => svc.configure('multi', rowKey, data));

        it('select adds to the existing selection', () => {
            svc.select(1);
            svc.select(2);
            expect(Array.from(svc.selectedKeys()).sort()).toEqual([1, 2]);
        });

        it('selectAll selects every row', () => {
            svc.selectAll();
            expect(svc.selectedKeys().size).toBe(data.length);
            expect(svc.isAllSelected()).toBe(true);
        });

        it('isSomeSelected detects partial selection', () => {
            svc.select(1);
            svc.select(2);
            expect(svc.isSomeSelected()).toBe(true);
            expect(svc.isAllSelected()).toBe(false);
        });

        it('selectRangeExclusive replaces selection with anchor..to range', () => {
            svc.select(2); // anchor
            svc.selectRangeExclusive(4);
            expect(Array.from(svc.selectedKeys()).sort()).toEqual([2, 3, 4]);
        });

        it('selectRange extends the current selection (does not clear)', () => {
            svc.select(1);
            svc.selectRange(3); // anchor was 1
            expect(Array.from(svc.selectedKeys()).sort()).toEqual([1, 2, 3]);
        });

        it('handleClick: shift extends, ctrl/meta toggles, plain selects-only', () => {
            svc.handleClick(1, { shiftKey: false, ctrlKey: false, metaKey: false });
            expect(Array.from(svc.selectedKeys())).toEqual([1]);

            svc.handleClick(3, { shiftKey: true, ctrlKey: false, metaKey: false });
            expect(Array.from(svc.selectedKeys()).sort()).toEqual([1, 2, 3]);

            svc.handleClick(2, { shiftKey: false, ctrlKey: true, metaKey: false });
            expect(svc.isSelected(2)).toBe(false);
            expect(svc.isSelected(1)).toBe(true);
            expect(svc.isSelected(3)).toBe(true);
        });

        it('updateDataSource prunes selections of rows that no longer exist', () => {
            svc.select(1);
            svc.select(5);
            svc.updateDataSource([{ id: 1, name: 'a' }]);
            expect(Array.from(svc.selectedKeys())).toEqual([1]);
        });
    });

    describe('navigation helpers', () => {
        beforeEach(() => svc.configure('multi', rowKey, data));

        it('getNextRowKey returns the next key or null at the end', () => {
            expect(svc.getNextRowKey(2)).toBe(3);
            expect(svc.getNextRowKey(5)).toBeNull();
        });

        it('getPreviousRowKey returns the previous key or null at the start', () => {
            expect(svc.getPreviousRowKey(2)).toBe(1);
            expect(svc.getPreviousRowKey(1)).toBeNull();
        });
    });

    it('reset clears all state', () => {
        svc.configure('multi', rowKey, data);
        svc.selectAll();
        svc.setFocus(2, 1);
        svc.reset();
        expect(svc.selectedKeys().size).toBe(0);
        expect(svc.anchorKey()).toBeNull();
        expect(svc.focusedRowKey()).toBeNull();
        expect(svc.focusedColIndex()).toBe(0);
    });
});
