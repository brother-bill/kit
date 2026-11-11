import { TestBed } from '@angular/core/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { LibDateCellComponent } from './lib-date-cell.component';
import type { CellEditSaveEvent } from './lib-editable-cell.types';

/** The protected handler the datepicker's apply calls. */
interface PickerHandler {
    onDateChange(date: Date | null): void;
}

/**
 * A picked day saves as that day, `YYYY-MM-DD` in the reader's own zone.
 * Run east of Greenwich, where reading a local midnight through UTC (the
 * cell's old `toISOString()`) lands on the day before. Node re-reads `TZ`
 * when it is assigned; the first test asserts the switch took, so the block
 * cannot pass vacuously under UTC.
 */
describe('LibDateCellComponent — saving a picked day', () => {
    const saved = process.env['TZ'];
    beforeAll(() => {
        process.env['TZ'] = 'Asia/Tokyo';
    });
    afterAll(() => {
        if (saved === undefined) delete process.env['TZ'];
        else process.env['TZ'] = saved;
    });

    let saves: CellEditSaveEvent<string>[];

    const pick = (value: string | Date, date: Date | null) => {
        const fixture = TestBed.createComponent(LibDateCellComponent);
        fixture.componentRef.setInput('value', value);
        fixture.componentRef.setInput('readonly', true);
        fixture.componentInstance.save.subscribe(event => saves.push(event));
        fixture.detectChanges();
        (fixture.componentInstance as unknown as PickerHandler).onDateChange(date);
    };

    beforeEach(() => {
        saves = [];
        TestBed.configureTestingModule({});
    });

    it('is running east of UTC', () => {
        expect(new Date(2026, 8, 15).getTimezoneOffset()).toBe(-540);
    });

    it('saves the local day picked, not the UTC day before it', () => {
        pick('2026-09-14', new Date(2026, 8, 15));
        expect(saves).toEqual([{ value: '2026-09-15', originalValue: '2026-09-14' }]);
    });

    it('reads a Date value in local time too, so re-picking its own day saves nothing', () => {
        pick(new Date(2026, 8, 15), new Date(2026, 8, 15));
        expect(saves).toEqual([]);
    });

    it('saves nothing for a cleared pick', () => {
        pick('2026-09-14', null);
        expect(saves).toEqual([]);
    });
});
