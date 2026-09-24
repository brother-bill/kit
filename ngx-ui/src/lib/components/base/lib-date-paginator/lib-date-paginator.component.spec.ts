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

    describe('week mode', () => {
        const paginatorOf = (fixture: ReturnType<typeof TestBed.createComponent<HostComponent>>) =>
            fixture.debugElement.query(({ name }) => name === 'lib-date-paginator')
                .componentInstance as LibDatePaginatorComponent;

        const weekOf = (start: Date): DateRangeValue => {
            const end = new Date(start);
            end.setDate(end.getDate() + 6);
            return { preset: null, start, end };
        };

        it('reads a Monday–Sunday range as a week and labels both ends', () => {
            setup();
            const fixture = TestBed.createComponent(HostComponent);
            fixture.componentInstance.value.set(weekOf(new Date(2026, 8, 21))); // Mon Sep 21
            fixture.detectChanges();
            const paginator = paginatorOf(fixture);
            expect(paginator.displayMode()).toBe('week');
            expect(paginator.canNavigateArrows()).toBe(true);
            expect(paginator.displayLabel()).toBe('Sep 21 – Sep 27, 2026');
            const label = (fixture.nativeElement as HTMLElement).querySelector('.label-text');
            expect(label?.textContent).toContain('Sep 21 – Sep 27, 2026');
        });

        it('names the year on both ends when the week crosses New Year', () => {
            setup();
            const fixture = TestBed.createComponent(HostComponent);
            fixture.componentInstance.value.set(weekOf(new Date(2025, 11, 29))); // Mon Dec 29
            fixture.detectChanges();
            expect(paginatorOf(fixture).displayLabel()).toBe('Dec 29, 2025 – Jan 4, 2026');
        });

        it('does not treat seven days that start mid-week as a week page', () => {
            setup();
            const fixture = TestBed.createComponent(HostComponent);
            fixture.componentInstance.value.set(weekOf(new Date(2026, 8, 23))); // Wednesday
            fixture.detectChanges();
            expect(paginatorOf(fixture).displayMode()).toBe('range');
            expect(paginatorOf(fixture).canNavigateArrows()).toBe(false);
        });

        it('pages by whole weeks with the arrow buttons, across a month boundary', () => {
            setup();
            const fixture = TestBed.createComponent(HostComponent);
            fixture.componentInstance.value.set(weekOf(new Date(2026, 8, 28))); // Mon Sep 28
            fixture.detectChanges();
            const el = fixture.nativeElement as HTMLElement;
            const [prev, , next] = [...el.querySelectorAll<HTMLButtonElement>('button')];

            next.click();
            fixture.detectChanges();
            let value = fixture.componentInstance.value();
            expect(value?.start).toEqual(new Date(2026, 9, 5)); // Mon Oct 5
            expect(value?.end).toEqual(new Date(2026, 9, 11)); // Sun Oct 11
            expect(value?.preset).toBeNull();

            prev.click();
            prev.click();
            fixture.detectChanges();
            value = fixture.componentInstance.value();
            expect(value?.start).toEqual(new Date(2026, 8, 21));
            expect(value?.end).toEqual(new Date(2026, 8, 27));
            expect(paginatorOf(fixture).displayMode()).toBe('week');
        });

        it('names the arrows and the trigger for weeks', () => {
            setup();
            const fixture = TestBed.createComponent(HostComponent);
            fixture.componentInstance.value.set(weekOf(new Date(2026, 8, 21)));
            fixture.detectChanges();
            const buttons = [
                ...(fixture.nativeElement as HTMLElement).querySelectorAll('button'),
            ].map(b => b.getAttribute('aria-label'));
            expect(buttons[0]).toBe('a11y.previous_week');
            expect(buttons[1]).toBe('a11y.select_week, Sep 21 – Sep 27, 2026');
            expect(buttons[2]).toBe('a11y.next_week');
        });

        it('picking a day in the panel selects the week that contains it', () => {
            setup();
            const fixture = TestBed.createComponent(HostComponent);
            fixture.componentInstance.value.set(weekOf(new Date(2026, 8, 21)));
            fixture.detectChanges();
            const paginator = paginatorOf(fixture);
            paginator.togglePanel();
            fixture.detectChanges();
            expect(paginator.isOpen()).toBe(true);

            paginator.onDaySelected(new Date(2026, 9, 15)); // Thursday Oct 15
            fixture.detectChanges();
            const value = fixture.componentInstance.value();
            expect(value?.start).toEqual(new Date(2026, 9, 12)); // Mon Oct 12
            expect(value?.end).toEqual(new Date(2026, 9, 18)); // Sun Oct 18
            expect(paginator.isOpen()).toBe(false);
        });

        it('a Sunday picked in the panel belongs to the week before it', () => {
            setup();
            const fixture = TestBed.createComponent(HostComponent);
            fixture.componentInstance.value.set(weekOf(new Date(2026, 8, 21)));
            fixture.detectChanges();
            paginatorOf(fixture).onDaySelected(new Date(2026, 9, 4)); // Sunday Oct 4
            fixture.detectChanges();
            expect(fixture.componentInstance.value()?.start).toEqual(new Date(2026, 8, 28));
        });

        it('keeps month paging for month values', () => {
            setup();
            const fixture = TestBed.createComponent(HostComponent);
            fixture.componentInstance.value.set({
                preset: null,
                start: new Date(2026, 3, 1),
                end: new Date(2026, 3, 30),
            });
            fixture.detectChanges();
            paginatorOf(fixture).next();
            fixture.detectChanges();
            expect(fixture.componentInstance.value()?.start).toEqual(new Date(2026, 4, 1));
        });
    });

    it('labels an empty value with the consumer-supplied allTimeLabel', () => {
        setup();
        @Component({
            standalone: true,
            imports: [LibDatePaginatorComponent],
            template: `<lib-date-paginator [value]="null" allTimeLabel="Todo el tiempo" />`,
        })
        class LabelledHost {}
        const fixture = TestBed.createComponent(LabelledHost);
        fixture.detectChanges();
        const label = (fixture.nativeElement as HTMLElement).querySelector('.label-text');
        expect(label?.textContent).toContain('Todo el tiempo');
    });

    it('defaults the empty label to "All Time"', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-date-paginator');
        expect((panelDe.componentInstance as LibDatePaginatorComponent).displayLabel()).toBe(
            'All Time',
        );
    });
});
