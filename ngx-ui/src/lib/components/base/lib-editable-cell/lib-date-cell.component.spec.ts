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

/**
 * The cell's accessible name carries the date as it is shown (WCAG 2.5.3,
 * label in name; axe `label-content-name-mismatch`): "Date: Nov 13, 2026",
 * never a spelled-out "November 13, 2026" beside a visible "Nov 13, 2026".
 */
describe('LibDateCellComponent — accessible name', () => {
    beforeEach(() => {
        TestBed.configureTestingModule({});
    });

    const render = (inputs: Record<string, unknown>) => {
        const fixture = TestBed.createComponent(LibDateCellComponent);
        for (const [name, value] of Object.entries(inputs)) {
            fixture.componentRef.setInput(name, value);
        }
        fixture.detectChanges();
        const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
            'button.lib-date-cell',
        )!;
        const visible = button.querySelector('.cell-value')!.textContent!.trim();
        return { button, visible, name: button.getAttribute('aria-label')! };
    };

    it('shows the date in the default format and names the button with that same text', () => {
        const { visible, name } = render({ value: '2026-11-13' });
        expect(visible).toBe('Nov 13, 2026');
        expect(name).toBe('Date: Nov 13, 2026. Click to edit.');
        expect(name).toContain(visible);
    });

    it('follows a custom dateFormat in both the text and the name', () => {
        const { visible, name } = render({ value: '2026-11-13', dateFormat: 'MM/dd/y' });
        expect(visible).toBe('11/13/2026');
        expect(name).toBe('Date: 11/13/2026. Click to edit.');
    });

    it('drops the edit hint when readonly or disabled, and marks an override', () => {
        expect(render({ value: '2026-11-13', readonly: true }).name).toBe('Date: Nov 13, 2026');
        expect(render({ value: '2026-11-13', disabled: true }).name).toBe('Date: Nov 13, 2026');
        expect(
            render({ value: '2026-11-13', originalValue: '2026-11-10', readonly: true }).name,
        ).toBe('Date: Nov 13, 2026 (modified)');
    });

    it('says "No date" for an empty value, with no visible text to contradict it', () => {
        const { visible, name } = render({ value: '', readonly: true });
        expect(visible).toBe('');
        expect(name).toBe('Date: No date');
    });
});
