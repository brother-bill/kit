import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { LibCalendarComponent, type LibCalendarView } from './lib-calendar.component';

@Component({
    standalone: true,
    imports: [LibCalendarComponent],
    template: `
        <lib-calendar
            [startAt]="startAt()"
            [selected]="selected()"
            [startView]="startView()"
            (selectedChange)="picked = $event"
            (monthSelected)="month = $event" />
    `,
})
class HostComponent {
    startAt = signal(new Date(2025, 5, 15)); // Jun 15 2025
    selected = signal<Date | null>(new Date(2025, 5, 15));
    startView = signal<LibCalendarView>('month');
    picked: Date | null = null;
    month: Date | null = null;
}

describe('LibCalendarComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        return {
            fixture,
            cells: () =>
                Array.from(
                    fixture.nativeElement.querySelectorAll('.lib-calendar__cell'),
                ) as HTMLButtonElement[],
        };
    };

    it('renders a 6-week day grid with an ARIA grid role', () => {
        const { fixture, cells } = setup();
        expect(fixture.nativeElement.querySelector('[role="grid"]')).not.toBeNull();
        expect(cells().length).toBe(42); // 6 weeks × 7 days
    });

    it('marks the selected day with aria-selected', () => {
        const { cells } = setup();
        const sel = cells().find(c => c.getAttribute('aria-selected') === 'true');
        expect(sel?.textContent.trim()).toBe('15');
    });

    it('emits selectedChange when a day is clicked', () => {
        const { fixture, cells } = setup();
        const day20 = cells().find(c => c.textContent.trim() === '20' && !c.classList.contains('is-other-month'));
        day20!.click();
        fixture.detectChanges();
        expect(fixture.componentInstance.picked?.getDate()).toBe(20);
    });

    it('arrow keys move the Aria grid focus target within the rendered window', () => {
        const { fixture, cells } = setup();
        const grid = fixture.nativeElement.querySelector('[role="grid"]') as HTMLElement;
        const activeCell = () =>
            fixture.nativeElement.querySelector('.lib-calendar__cell[data-active="true"]') as HTMLElement;
        // Initial roving target is the selected date.
        expect(activeCell().textContent.trim()).toBe('15');
        expect(activeCell().getAttribute('tabindex')).toBe('0');
        grid.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
        fixture.detectChanges();
        expect(activeCell().textContent.trim()).toBe('16');
        expect(cells().filter(c => c.getAttribute('tabindex') === '0').length).toBe(1);
    });

    it('PageDown re-anchors to the next month and moves focus to the same day', async () => {
        const { fixture } = setup();
        const grid = fixture.nativeElement.querySelector('[role="grid"]') as HTMLElement;
        grid.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true }));
        fixture.detectChanges();
        await fixture.whenStable();
        expect(
            (fixture.nativeElement.querySelector('.lib-calendar__period') as HTMLElement).textContent,
        ).toContain('Jul 2025');
        const target = new Date(2025, 6, 15).getTime();
        expect(document.activeElement?.getAttribute('data-time')).toBe('' + target);
    });

    it('Enter picks the focused day (Aria consumes the native click)', () => {
        const { fixture } = setup();
        const grid = fixture.nativeElement.querySelector('[role="grid"]') as HTMLElement;
        grid.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
        fixture.detectChanges();
        grid.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        fixture.detectChanges();
        expect(fixture.componentInstance.picked?.getDate()).toBe(16);
    });

    it('emits monthSelected from the year view', () => {
        const { fixture } = setup();
        fixture.componentInstance.startView.set('year');
        const f2 = TestBed.createComponent(HostComponent);
        f2.componentInstance.startView.set('year');
        f2.detectChanges();
        const monthCells = Array.from(
            f2.nativeElement.querySelectorAll('.lib-calendar__period-cell'),
        ) as HTMLButtonElement[];
        expect(monthCells.length).toBe(12);
        monthCells[2].click(); // March
        f2.detectChanges();
        expect(f2.componentInstance.month?.getMonth()).toBe(2);
    });

    describe('header names (audit LIB-29)', () => {
        const header = (fixture: { nativeElement: HTMLElement }) => {
            const [previous, next] = Array.from(
                fixture.nativeElement.querySelectorAll<HTMLButtonElement>('.lib-calendar__nav'),
            );
            const period = fixture.nativeElement.querySelector<HTMLButtonElement>('.lib-calendar__period')!;
            return { previous, next, period };
        };

        it('names the arrows by what one step moves, in each view', () => {
            const { fixture } = setup();
            const { previous, next, period } = header(fixture);
            expect(previous.getAttribute('aria-label')).toBe('Previous month');
            expect(next.getAttribute('aria-label')).toBe('Next month');

            period.click(); // month → multi-year
            fixture.detectChanges();
            expect(previous.getAttribute('aria-label')).toBe('Previous 24 years');
            expect(next.getAttribute('aria-label')).toBe('Next 24 years');

            period.click(); // multi-year → year
            fixture.detectChanges();
            expect(previous.getAttribute('aria-label')).toBe('Previous year');
            expect(next.getAttribute('aria-label')).toBe('Next year');
        });

        it('keeps the period button\'s visible text at the start of its name (2.5.3)', () => {
            const { fixture } = setup();
            const { period } = header(fixture);
            const visible = period.textContent!.trim();
            expect(visible).not.toBe('');
            expect(period.getAttribute('aria-label')).toBe(`${visible}, Change view`);
        });

        it('uses the app translation when it has one', () => {
            TestBed.configureTestingModule({ imports: [HostComponent, TranslateModule.forRoot()] });
            const translate = TestBed.inject(TranslateService);
            translate.setTranslation('es', {
                a11y: { previous_month: 'Mes anterior', next_month: 'Mes siguiente' },
            });
            translate.use('es');
            const fixture = TestBed.createComponent(HostComponent);
            fixture.detectChanges();
            const { previous, next } = header(fixture);
            expect(previous.getAttribute('aria-label')).toBe('Mes anterior');
            expect(next.getAttribute('aria-label')).toBe('Mes siguiente');
        });
    });
});
