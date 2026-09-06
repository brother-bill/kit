import { TestBed } from '@angular/core/testing';
import { Component, signal, type WritableSignal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';
import {
    LibDateRangeSelectPanelComponent,
    type DateRangeValue,
} from './lib-date-range-select-panel.component';

class FakeLoader {
    getTranslation() {
        return of({});
    }
}

@Component({
    standalone: true,
    imports: [LibDateRangeSelectPanelComponent],
    template: `<lib-date-range-select-panel label="Date" [(value)]="value" />`,
})
class HostComponent {
    value: WritableSignal<DateRangeValue | null> = signal<DateRangeValue | null>(null);
}

@Component({
    standalone: true,
    imports: [LibDateRangeSelectPanelComponent],
    template: `<lib-date-range-select-panel
        label="Date"
        [(value)]="value"
        [referenceDate]="referenceDate" />`,
})
class PinnedClockHostComponent {
    value: WritableSignal<DateRangeValue | null> = signal<DateRangeValue | null>(null);
    referenceDate = new Date(2026, 5, 15);
}

const setup = () =>
    TestBed.configureTestingModule({
        imports: [
            HostComponent,
            PinnedClockHostComponent,
            TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
        ],
    });

describe('LibDateRangeSelectPanelComponent', () => {
    it('two-way [(value)] binding works (regression: model-shadow bug)', () => {
        // Prior to REDUX-07, this panel had a manual `valueChange = output<>()` that
        // shadowed the model's auto-output. This test guards against the shadow returning.
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const panelDe = fixture.debugElement.query(
            ({ name }) => name === 'lib-date-range-select-panel',
        );
        const panel = panelDe.componentInstance as LibDateRangeSelectPanelComponent;

        const range: DateRangeValue = {
            preset: 'last30days',
            start: new Date('2026-01-01'),
            end: new Date('2026-01-30'),
        };
        panel.value.set(range);
        fixture.detectChanges();

        // The parent's signal must reflect the child's `value.set` via the auto-output.
        expect(fixture.componentInstance.value()).toEqual(range);
    });

    it('clear() resets value to null and propagates upstream', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        const initial: DateRangeValue = {
            preset: null,
            start: new Date('2026-02-01'),
            end: new Date('2026-02-15'),
        };
        fixture.componentInstance.value.set(initial);
        fixture.detectChanges();

        const panelDe = fixture.debugElement.query(
            ({ name }) => name === 'lib-date-range-select-panel',
        );
        const panel = panelDe.componentInstance as LibDateRangeSelectPanelComponent;

        panel.clear();
        fixture.detectChanges();
        expect(fixture.componentInstance.value()).toBeNull();
    });

    it('referenceDate pins the clock the preset labels read (stories/VRT determinism)', () => {
        setup();
        const fixture = TestBed.createComponent(PinnedClockHostComponent);
        fixture.detectChanges();

        const panelDe = fixture.debugElement.query(
            ({ name }) => name === 'lib-date-range-select-panel',
        );
        const panel = panelDe.componentInstance as LibDateRangeSelectPanelComponent;

        // June 2026, whatever today's real date is.
        expect(panel.presetOptions().find(o => o.value === 'thisMonth')?.label).toBe(
            'This month (June)',
        );
        expect(panel.presetOptions().find(o => o.value === 'lastMonth')?.label).toBe(
            'Last month (May)',
        );

        panel.value.set({ preset: 'thisMonth', start: new Date(2026, 5, 1), end: new Date(2026, 5, 30) });
        fixture.detectChanges();
        expect(panel.displayValue()).toBe('This month (June)');
    });

    it('displayValue falls back to label when no selection', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const panelDe = fixture.debugElement.query(
            ({ name }) => name === 'lib-date-range-select-panel',
        );
        const panel = panelDe.componentInstance as LibDateRangeSelectPanelComponent;
        expect(panel.displayValue()).toBe('Date');
    });

    it('custom range: first calendar click arms end-date selection, second click emits the range', async () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        // Let the afterRenderEffect that syncs value -> calendarRange run first.
        await fixture.whenStable();
        fixture.detectChanges();

        const calendarDe = fixture.debugElement.query(({ name }) => name === 'lib-calendar');
        expect(calendarDe).not.toBeNull();

        const start = new Date(2026, 0, 10);
        const end = new Date(2026, 0, 20);

        calendarDe.triggerEventHandler('selectedChange', start);
        fixture.detectChanges();

        // Mid-selection: hint prompts for the end date, nothing emitted yet.
        const hint = fixture.nativeElement.querySelector('.calendar-hint') as HTMLElement;
        expect(hint.textContent).toContain('Select end date');
        expect(fixture.componentInstance.value()).toBeNull();

        calendarDe.triggerEventHandler('selectedChange', end);
        fixture.detectChanges();

        expect(fixture.componentInstance.value()).toEqual({ preset: null, start, end });
    });

    it('hasSelection reflects whether a value is set', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const panelDe = fixture.debugElement.query(
            ({ name }) => name === 'lib-date-range-select-panel',
        );
        const panel = panelDe.componentInstance as LibDateRangeSelectPanelComponent;

        expect(panel.hasSelection()).toBe(false);
        panel.value.set({ preset: 'thisMonth', start: new Date(), end: new Date() });
        fixture.detectChanges();
        expect(panel.hasSelection()).toBe(true);
    });
});
