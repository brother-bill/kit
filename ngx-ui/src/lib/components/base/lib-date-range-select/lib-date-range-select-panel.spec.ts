import { TestBed } from '@angular/core/testing';
import { Component, signal, type WritableSignal } from '@angular/core';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { OverlayPositionBuilder } from '@angular/cdk/overlay';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';
import {
    LibDateRangeSelectPanelComponent,
    type DateRangePreset,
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

/** A pill trigger the panel is wired to, and another element elsewhere (a paginator label). */
@Component({
    standalone: true,
    imports: [LibDateRangeSelectPanelComponent],
    template: `
        <div role="toolbar" aria-label="Filters">
            <button #pill type="button" class="pill">Date</button>
        </div>
        <button #elsewhere type="button" class="elsewhere">Apr 2026</button>
        <lib-date-range-select-panel
            #panel
            label="Date"
            [triggerElement]="pill"
            [presets]="presets()"
            [(value)]="value"
            (presetSelect)="picked.push($event)" />
    `,
})
class TriggersHostComponent {
    value: WritableSignal<DateRangeValue | null> = signal<DateRangeValue | null>(null);
    presets = signal<readonly DateRangePreset[] | null>(null);
    picked: string[] = [];
}

const setup = () =>
    TestBed.configureTestingModule({
        imports: [
            HostComponent,
            PinnedClockHostComponent,
            TriggersHostComponent,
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

        // Mid-selection: hint names the first day and asks for the last,
        // nothing emitted yet.
        const hint = fixture.nativeElement.querySelector('.calendar-hint') as HTMLElement;
        expect(hint.textContent.trim()).toBe('From Jan 10, 2026, now pick the last day.');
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

    describe('opening at another element', () => {
        afterEach(() => vi.restoreAllMocks());

        const create = () => {
            setup();
            const fixture = TestBed.createComponent(TriggersHostComponent);
            fixture.detectChanges();
            const el = fixture.nativeElement as HTMLElement;
            const pill = el.querySelector<HTMLButtonElement>('button.pill')!;
            const elsewhere = el.querySelector<HTMLButtonElement>('button.elsewhere')!;
            const panel = fixture.debugElement.query(
                ({ name }) => name === 'lib-date-range-select-panel',
            ).componentInstance as LibDateRangeSelectPanelComponent;
            return { fixture, pill, elsewhere, panel };
        };

        it('open({ trigger }) anchors the popup to that element and restores focus to it', () => {
            const connectedTo = vi.spyOn(OverlayPositionBuilder.prototype, 'flexibleConnectedTo');
            const { fixture, pill, elsewhere, panel } = create();

            elsewhere.focus();
            panel.open({ trigger: elsewhere });
            fixture.detectChanges();

            expect(panel.isOpen()).toBe(true);
            expect(panel.activeTrigger()).toBe(elsewhere);
            expect(connectedTo).toHaveBeenCalledWith(elsewhere);

            // Wherever focus is at close, it goes back to where the popup opened.
            pill.focus();
            panel.close();
            fixture.detectChanges();
            expect(panel.isOpen()).toBe(false);
            expect(panel.activeTrigger()).toBeNull();
            expect(document.activeElement).toBe(elsewhere);
        });

        it('open() with no trigger still anchors to triggerElement', () => {
            const connectedTo = vi.spyOn(OverlayPositionBuilder.prototype, 'flexibleConnectedTo');
            const { fixture, pill, panel } = create();

            panel.open();
            fixture.detectChanges();
            expect(connectedTo).toHaveBeenCalledWith(pill);
            expect(panel.activeTrigger()).toBe(pill);

            panel.close();
            expect(document.activeElement).toBe(pill);
        });

        it('Left/Right in the list hand off to the pill only when opened from it', () => {
            const { fixture, pill, elsewhere, panel } = create();
            const pillKeys: string[] = [];
            pill.addEventListener('keydown', e => pillKeys.push(e.key));

            panel.open({ trigger: elsewhere });
            fixture.detectChanges();
            const option = document.querySelector<HTMLElement>('.preset-option')!;
            option.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
            expect(panel.isOpen()).toBe(true);
            expect(pillKeys).toEqual([]);
            panel.close();

            panel.open();
            fixture.detectChanges();
            document
                .querySelector<HTMLElement>('.preset-option')!
                .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
            expect(panel.isOpen()).toBe(false);
            expect(pillKeys).toEqual(['ArrowRight']);
        });
    });

    describe('presets input', () => {
        const presets: DateRangePreset[] = [
            {
                value: 'thisMonth',
                label: 'This month',
                range: {
                    preset: 'thisMonth',
                    start: new Date(2026, 8, 1),
                    end: new Date(2026, 8, 30),
                },
            },
            {
                value: 'last12Months',
                label: 'Last 12 months',
                range: { preset: null, start: new Date(2025, 9, 1), end: new Date(2026, 8, 30) },
            },
        ];

        const create = () => {
            setup();
            const fixture = TestBed.createComponent(TriggersHostComponent);
            fixture.componentInstance.presets.set(presets);
            fixture.detectChanges();
            const panel = fixture.debugElement.query(
                ({ name }) => name === 'lib-date-range-select-panel',
            ).componentInstance as LibDateRangeSelectPanelComponent;
            return { fixture, panel };
        };

        it('replaces the built-in list', () => {
            const { fixture } = create();
            const labels = [
                ...(fixture.nativeElement as HTMLElement).querySelectorAll('.preset-label'),
            ].map(el => el.textContent.trim());
            expect(labels).toEqual(['This month', 'Last 12 months']);
        });

        it('picking one sets its range, carries its tag and emits presetSelect', async () => {
            const { fixture, panel } = create();
            await fixture.whenStable();
            panel.open();
            fixture.detectChanges();

            // Keyboard path: down to the second preset, Enter to pick it.
            const list = document.querySelector<HTMLElement>('[ngListbox]')!;
            list.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
            fixture.detectChanges();
            list.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            fixture.detectChanges();

            expect(fixture.componentInstance.value()).toEqual({
                preset: null,
                start: new Date(2025, 9, 1),
                end: new Date(2026, 8, 30),
            });
            expect(fixture.componentInstance.picked).toEqual(['last12Months']);
            expect(panel.isOpen()).toBe(false);
        });

        it('a value matching a preset range, to the day, selects and names that preset', () => {
            const { fixture, panel } = create();
            // No ngx-ui tag on this one: it is matched by its dates.
            fixture.componentInstance.value.set({
                preset: null,
                start: new Date(2025, 9, 1),
                end: new Date(2026, 8, 30),
            });
            fixture.detectChanges();
            expect(panel.activePreset()).toBe('last12Months');
            expect(panel.displayValue()).toBe('Last 12 months');

            // A tag the list does not match by range names no preset.
            fixture.componentInstance.value.set({
                preset: 'thisMonth',
                start: new Date(2026, 7, 1),
                end: new Date(2026, 7, 31),
            });
            fixture.detectChanges();
            expect(panel.activePreset()).toBeNull();
            expect(panel.displayValue()).toBe('Aug 1, 2026 - Aug 31, 2026');
        });
    });
    it('is a dialog named by its label, and asks for the first day before any pick', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        const popup = el.querySelector('.lib-date-range-select-popup')!;
        expect(popup.getAttribute('role')).toBe('dialog');
        expect(popup.getAttribute('aria-label')).toBe('Date');
        const section = el.querySelector('.custom-calendar-section')!;
        expect(section.getAttribute('role')).toBe('group');
        expect(el.querySelector(`#${section.getAttribute('aria-labelledby')}`)?.textContent).toBe(
            'Custom range',
        );
        // No limit, no limit sentence.
        expect(section.hasAttribute('aria-describedby')).toBe(false);
        expect(el.querySelector('.calendar-limit')).toBeNull();
        expect(el.querySelector('.calendar-hint')?.textContent.trim()).toBe('Pick the first day.');
    });

    describe('maxRangeDays', () => {
        @Component({
            standalone: true,
            imports: [LibDateRangeSelectPanelComponent],
            template: `<lib-date-range-select-panel
                label="Period"
                [(value)]="value"
                [maxRangeDays]="10"
                customRangeLabel="Your own"
                pickStartHint="First day?"
                pickEndHint="After {start}: last day?"
                rangeLimitHint="Up to {days} days." />`,
        })
        class LimitedHostComponent {
            value: WritableSignal<DateRangeValue | null> = signal<DateRangeValue | null>(null);
        }

        it('bounds the calendar either side of the first day, says the limit, and takes the copy given', () => {
            TestBed.configureTestingModule({ imports: [LimitedHostComponent] });
            const fixture = TestBed.createComponent(LimitedHostComponent);
            fixture.detectChanges();
            const el = fixture.nativeElement as HTMLElement;
            const calendarDe = fixture.debugElement.query(({ name }) => name === 'lib-calendar');
            const calendar = calendarDe.componentInstance as {
                minDate: () => Date | null;
                maxDate: () => Date | null;
            };

            const section = el.querySelector('.custom-calendar-section')!;
            const limit = el.querySelector(`#${section.getAttribute('aria-describedby')}`)!;
            expect(limit.textContent.trim()).toBe('Up to 10 days.');
            expect(el.querySelector(`#${section.getAttribute('aria-labelledby')}`)?.textContent).toBe(
                'Your own',
            );
            expect(el.querySelector('.calendar-hint')?.textContent.trim()).toBe('First day?');
            expect(calendar.minDate()).toBeNull();
            expect(calendar.maxDate()).toBeNull();

            calendarDe.triggerEventHandler('selectedChange', new Date(2026, 0, 10));
            fixture.detectChanges();
            expect(calendar.minDate()).toEqual(new Date(2026, 0, 1));
            expect(calendar.maxDate()).toEqual(new Date(2026, 0, 19));
            expect(el.querySelector('.calendar-hint')?.textContent.trim()).toBe(
                'After Jan 10, 2026: last day?',
            );

            calendarDe.triggerEventHandler('selectedChange', new Date(2026, 0, 19));
            fixture.detectChanges();
            expect(fixture.componentInstance.value()).toEqual({
                preset: null,
                start: new Date(2026, 0, 10),
                end: new Date(2026, 0, 19),
            });
            expect(calendar.maxDate()).toBeNull();
        });
    });

    it('closing mid-pick drops the first day: reopening starts over', async () => {
        setup();
        const fixture = TestBed.createComponent(TriggersHostComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        const panel = fixture.debugElement.query(
            ({ name }) => name === 'lib-date-range-select-panel',
        ).componentInstance as LibDateRangeSelectPanelComponent;
        panel.open();
        fixture.detectChanges();
        const calendarDe = fixture.debugElement.query(({ name }) => name === 'lib-calendar');
        calendarDe.triggerEventHandler('selectedChange', new Date(2026, 0, 10));
        fixture.detectChanges();
        expect(panel.calendarRange().start).toEqual(new Date(2026, 0, 10));

        panel.close();
        panel.open();
        fixture.detectChanges();
        expect(panel.calendarRange()).toEqual({ start: null, end: null });
        expect(document.querySelector('.calendar-hint')?.textContent.trim()).toBe(
            'Pick the first day.',
        );
        panel.close();
    });

    it('picking the selected preset again keeps it and closes', async () => {
        setup();
        const fixture = TestBed.createComponent(TriggersHostComponent);
        const presets: DateRangePreset[] = [
            {
                value: 'thisMonth',
                label: 'This month',
                range: { preset: null, start: new Date(2026, 8, 1), end: new Date(2026, 8, 30) },
            },
        ];
        fixture.componentInstance.presets.set(presets);
        fixture.componentInstance.value.set({ ...presets[0].range! });
        fixture.detectChanges();
        await fixture.whenStable();
        const panel = fixture.debugElement.query(
            ({ name }) => name === 'lib-date-range-select-panel',
        ).componentInstance as LibDateRangeSelectPanelComponent;
        panel.open();
        fixture.detectChanges();
        expect(panel.selectedPreset()).toEqual(['thisMonth']);

        document
            .querySelector<HTMLElement>('[ngListbox]')!
            .dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        fixture.detectChanges();
        expect(panel.isOpen()).toBe(false);
        expect(panel.selectedPreset()).toEqual(['thisMonth']);
    });
});
