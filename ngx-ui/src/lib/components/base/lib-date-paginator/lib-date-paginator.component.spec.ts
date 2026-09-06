import { TestBed } from '@angular/core/testing';
import { Component, LOCALE_ID, signal, type WritableSignal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';
import { LibDatePaginatorComponent } from './lib-date-paginator.component';
import type { DateRangeValue } from '../lib-date-range-select/lib-date-range-select-panel.component';

class FakeLoader {
    getTranslation() {
        return of({});
    }
}

@Component({
    standalone: true,
    imports: [LibDatePaginatorComponent],
    template: `<lib-date-paginator [(value)]="value" />`,
})
class HostComponent {
    value: WritableSignal<DateRangeValue | null> = signal<DateRangeValue | null>(null);
}

const setup = () =>
    TestBed.configureTestingModule({
        imports: [
            HostComponent,
            TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
        ],
    });

describe('LibDatePaginatorComponent', () => {
    it('two-way [(value)] propagates changes (regression: model-shadow bug)', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-date-paginator');
        const panel = panelDe.componentInstance as LibDatePaginatorComponent;

        const value: DateRangeValue = {
            preset: 'thisMonth',
            start: new Date(2026, 3, 1),
            end: new Date(2026, 3, 30),
        };
        panel.value.set(value);
        fixture.detectChanges();
        expect(fixture.componentInstance.value()).toEqual(value);
    });

    it('previousMonth shifts value backwards when in month mode', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        const start = new Date(2026, 3, 1); // Apr 1
        const end = new Date(2026, 3, 30);
        fixture.componentInstance.value.set({ preset: 'thisMonth', start, end });
        fixture.detectChanges();

        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-date-paginator');
        const panel = panelDe.componentInstance as LibDatePaginatorComponent;
        panel.previousMonth();
        fixture.detectChanges();

        const next = fixture.componentInstance.value();
        expect(next?.start?.getMonth()).toBe(2); // March
        expect(next?.start?.getDate()).toBe(1);
    });

    it('nextMonth shifts value forward', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        const start = new Date(2026, 3, 1);
        const end = new Date(2026, 3, 30);
        fixture.componentInstance.value.set({ preset: 'thisMonth', start, end });
        fixture.detectChanges();

        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-date-paginator');
        const panel = panelDe.componentInstance as LibDatePaginatorComponent;
        panel.nextMonth();
        fixture.detectChanges();

        const next = fixture.componentInstance.value();
        expect(next?.start?.getMonth()).toBe(4); // May
    });

    it('displayMode reports "allTime" for null/empty value', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-date-paginator');
        const panel = panelDe.componentInstance as LibDatePaginatorComponent;
        expect(panel.displayMode()).toBe('allTime');
    });

    it('formats the month label via the injected LOCALE_ID, not a hardcoded locale', () => {
        setup();
        TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'ja' }] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.value.set({
            preset: null,
            start: new Date(2026, 3, 1),
            end: new Date(2026, 3, 30),
        });
        fixture.detectChanges();
        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-date-paginator');
        const panel = panelDe.componentInstance as LibDatePaginatorComponent;
        expect(panel.displayLabel()).toBe('2026年4月');
    });

    it('displayMode reports "month" when start/end span a full calendar month', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.value.set({
            preset: null,
            start: new Date(2026, 3, 1),
            end: new Date(2026, 3, 30),
        });
        fixture.detectChanges();
        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-date-paginator');
        const panel = panelDe.componentInstance as LibDatePaginatorComponent;
        expect(panel.displayMode()).toBe('month');
    });
});
