import { TestBed } from '@angular/core/testing';
import { Component, LOCALE_ID, signal, type WritableSignal } from '@angular/core';
import { describe, it, expect, vi } from 'vitest';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';
import {
    LibDatePaginatorComponent,
    type DatePaginatorPanelMode,
    type DatePaginatorStepper,
} from './lib-date-paginator.component';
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

@Component({
    standalone: true,
    imports: [LibDatePaginatorComponent],
    template: `<lib-date-paginator
        [(value)]="value"
        [panel]="mode()"
        [panelExpanded]="expanded()"
        [stepper]="stepper()"
        (labelActivate)="activated.push($event)" />`,
})
class ConfiguredHostComponent {
    value: WritableSignal<DateRangeValue | null> = signal<DateRangeValue | null>(null);
    mode = signal<DatePaginatorPanelMode>('external');
    expanded = signal(false);
    stepper = signal<DatePaginatorStepper | null>(null);
    activated: HTMLElement[] = [];
}

const setup = () =>
    TestBed.configureTestingModule({
        imports: [
            HostComponent,
            ConfiguredHostComponent,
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
            // A plain seven-day range: the arrows step it by its length, and
            // are named for a period, not a week.
            expect(paginatorOf(fixture).canNavigateArrows()).toBe(true);
            expect(paginatorOf(fixture).stepLabel()).toBe('period');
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

    describe('external panel mode', () => {
        const create = (mode: DatePaginatorPanelMode = 'external') => {
            setup();
            const fixture = TestBed.createComponent(ConfiguredHostComponent);
            fixture.componentInstance.mode.set(mode);
            fixture.componentInstance.value.set({
                preset: null,
                start: new Date(2026, 3, 1),
                end: new Date(2026, 3, 30),
            });
            fixture.detectChanges();
            const el = fixture.nativeElement as HTMLElement;
            const label = el.querySelector<HTMLButtonElement>('button.paginator-label-btn')!;
            const paginator = fixture.debugElement.query(
                ({ name }) => name === 'lib-date-paginator',
            ).componentInstance as LibDatePaginatorComponent;
            return { fixture, label, paginator };
        };

        const builtinPanel = () => document.querySelector('.date-paginator-panel');

        it('clicking the label emits labelActivate with the label and opens no panel of its own', () => {
            const { fixture, label, paginator } = create();
            label.click();
            fixture.detectChanges();

            expect(fixture.componentInstance.activated).toEqual([label]);
            expect(paginator.isOpen()).toBe(false);
            expect(builtinPanel()).toBeNull();
        });

        it('Enter, Space and ArrowDown on the label emit too', () => {
            const { fixture, label } = create();
            for (const key of ['Enter', ' ', 'ArrowDown']) {
                label.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
            }
            fixture.detectChanges();
            expect(fixture.componentInstance.activated).toEqual([label, label, label]);
        });

        it('ArrowDown does not re-emit while the consumer panel is open', () => {
            const { fixture, label } = create();
            fixture.componentInstance.expanded.set(true);
            fixture.detectChanges();
            label.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
            expect(fixture.componentInstance.activated).toEqual([]);
        });

        it('the label is a dialog trigger whose aria-expanded follows panelExpanded', () => {
            const { fixture, label } = create();
            expect(label.getAttribute('aria-haspopup')).toBe('dialog');
            expect(label.getAttribute('aria-expanded')).toBe('false');
            expect(label.classList.contains('is-open')).toBe(false);

            fixture.componentInstance.expanded.set(true);
            fixture.detectChanges();
            expect(label.getAttribute('aria-expanded')).toBe('true');
            expect(label.classList.contains('is-open')).toBe(true);
        });

        it('names the label for the range dialog it opens', () => {
            const { label } = create();
            expect(label.getAttribute('aria-label')).toBe('a11y.select_period, Apr 2026');
        });

        it('builtin mode is unchanged: the label toggles its own calendar and emits nothing', () => {
            const { fixture, label, paginator } = create('builtin');
            // panelExpanded is ignored in builtin mode.
            fixture.componentInstance.expanded.set(true);
            fixture.detectChanges();
            expect(label.getAttribute('aria-haspopup')).toBe('dialog');
            expect(label.getAttribute('aria-expanded')).toBe('false');
            expect(label.getAttribute('aria-label')).toBe('a11y.select_month, Apr 2026');

            label.click();
            fixture.detectChanges();
            expect(paginator.isOpen()).toBe(true);
            expect(label.getAttribute('aria-expanded')).toBe('true');
            expect(builtinPanel()).not.toBeNull();
            expect(fixture.componentInstance.activated).toEqual([]);

            label.click();
            fixture.detectChanges();
            expect(paginator.isOpen()).toBe(false);
        });

        it('the arrows still step in external mode', () => {
            const { fixture } = create();
            const [prev] = [
                ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
                    'button',
                ),
            ];
            prev.click();
            fixture.detectChanges();
            expect(fixture.componentInstance.value()?.start).toEqual(new Date(2026, 2, 1));
            expect(fixture.componentInstance.value()?.end).toEqual(new Date(2026, 2, 31));
        });
    });

    describe('range-length stepping', () => {
        const create = (value: DateRangeValue) => {
            setup();
            const fixture = TestBed.createComponent(HostComponent);
            fixture.componentInstance.value.set(value);
            fixture.detectChanges();
            const [prev, , next] = [
                ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
                    'button',
                ),
            ];
            const step = (button: HTMLButtonElement) => {
                button.click();
                fixture.detectChanges();
                return fixture.componentInstance.value();
            };
            return { fixture, prev, next, step };
        };

        it('a custom range steps by its day count in both directions', () => {
            // Jan 10 – Jan 19: ten days.
            const { prev, next, step } = create({
                preset: null,
                start: new Date(2026, 0, 10),
                end: new Date(2026, 0, 19),
            });
            expect(prev.disabled).toBe(false);
            expect(next.disabled).toBe(false);

            let value = step(prev);
            expect(value).toEqual({
                preset: null,
                start: new Date(2025, 11, 31),
                end: new Date(2026, 0, 9),
            });

            step(next);
            value = step(next);
            expect(value).toEqual({
                preset: null,
                start: new Date(2026, 0, 20),
                end: new Date(2026, 0, 29),
            });
        });

        it('a preset range ("Last 30 days") steps to the previous and next 30 days', () => {
            const { prev, next, step, fixture } = create({
                preset: 'last30days',
                start: new Date(2026, 7, 31),
                end: new Date(2026, 8, 29),
            });
            expect(
                fixture.debugElement.query(({ name }) => name === 'lib-date-paginator')
                    .componentInstance.displayMode(),
            ).toBe('preset');

            // The stepped range is no longer "the last 30 days", so it drops the tag.
            expect(step(prev)).toEqual({
                preset: null,
                start: new Date(2026, 7, 1),
                end: new Date(2026, 7, 30),
            });
            step(next);
            expect(step(next)).toEqual({
                preset: null,
                start: new Date(2026, 8, 30),
                end: new Date(2026, 9, 29),
            });
        });

        it('whole calendar months step by that many months, not by their day count', () => {
            // Jul 1 – Sep 30: a quarter.
            const { prev, next, step } = create({
                preset: null,
                start: new Date(2026, 6, 1),
                end: new Date(2026, 8, 30),
            });
            expect(step(prev)).toEqual({
                preset: null,
                start: new Date(2026, 3, 1),
                end: new Date(2026, 5, 30),
            });
            step(next);
            expect(step(next)).toEqual({
                preset: null,
                start: new Date(2026, 9, 1),
                end: new Date(2026, 11, 31),
            });
        });

        it('a day step that lands on a whole month reads as that month', () => {
            // May 31 – Jun 30: 31 days, not a whole month. One step on is July.
            const { next, step, fixture } = create({
                preset: null,
                start: new Date(2026, 4, 31),
                end: new Date(2026, 5, 30),
            });
            const value = step(next);
            expect(value?.start).toEqual(new Date(2026, 6, 1));
            expect(value?.end).toEqual(new Date(2026, 6, 31));
            const paginator = fixture.debugElement.query(
                ({ name }) => name === 'lib-date-paginator',
            ).componentInstance as LibDatePaginatorComponent;
            expect(paginator.displayMode()).toBe('month');
        });

        it('names the arrows for a period when they step by anything but a week or a month', () => {
            const { fixture } = create({
                preset: null,
                start: new Date(2026, 0, 10),
                end: new Date(2026, 0, 19),
            });
            const labels = [
                ...(fixture.nativeElement as HTMLElement).querySelectorAll('button'),
            ].map(b => b.getAttribute('aria-label'));
            expect(labels[0]).toBe('a11y.previous_period');
            expect(labels[2]).toBe('a11y.next_period');
        });

        it('month values still page by one month and keep their names', () => {
            const { fixture, prev, step } = create({
                preset: null,
                start: new Date(2026, 0, 1),
                end: new Date(2026, 0, 31),
            });
            expect(prev.getAttribute('aria-label')).toBe('a11y.previous_month');
            expect(step(prev)).toMatchObject({
                start: new Date(2025, 11, 1),
                end: new Date(2025, 11, 31),
            });
            expect(fixture.componentInstance.value()?.preset).toBeNull();
        });

        it('All Time and half-open ranges do not step', () => {
            const { prev, next, fixture } = create({
                preset: null,
                start: new Date(2026, 0, 10),
                end: null,
            });
            expect(prev.disabled).toBe(true);
            expect(next.disabled).toBe(true);

            fixture.componentInstance.value.set(null);
            fixture.detectChanges();
            expect(prev.disabled).toBe(true);
            expect(prev.getAttribute('aria-label')).toBe('a11y.previous_month');
        });

        it('a consumer stepper replaces the built-in stepping', () => {
            setup();
            const fixture = TestBed.createComponent(ConfiguredHostComponent);
            const stepped: DateRangeValue = {
                preset: null,
                start: new Date(2026, 0, 1),
                end: new Date(2026, 0, 5),
            };
            const stepper = vi.fn<DatePaginatorStepper>(() => stepped);
            fixture.componentInstance.stepper.set(stepper);
            const start: DateRangeValue = {
                preset: null,
                start: new Date(2026, 0, 10),
                end: new Date(2026, 0, 19),
            };
            fixture.componentInstance.value.set(start);
            fixture.detectChanges();

            const [prev] = [
                ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>(
                    'button',
                ),
            ];
            prev.click();
            fixture.detectChanges();
            expect(stepper).toHaveBeenCalledWith(start, -1);
            expect(fixture.componentInstance.value()).toBe(stepped);
        });
    });
});
