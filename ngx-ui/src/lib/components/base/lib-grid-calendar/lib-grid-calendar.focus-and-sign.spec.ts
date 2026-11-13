import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { By } from '@angular/platform-browser';
import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { LibGridCalendarComponent } from './lib-grid-calendar.component';
import type { CalendarDayData } from './lib-grid-calendar.types';

/**
 * Two bugs from the 2026-11-03 screenshot review of the transactions
 * calendar, both on main at the time:
 *
 * 1. Tab from "Go to today" into the grid switched the month (Nov → Oct) and,
 *    through the consumer's month loading, added a date filter. Every
 *    rendered month kept a tab stop (a buffer month's whole grid, a month in
 *    range its roving day), so Tab landed in the month rendered above the
 *    one on screen and the browser scrolled it into view. Focus alone must
 *    never move the month.
 * 2. A day with money both ways read '↑±$3,243': an arrow AND a ± on one
 *    net. It now wears one sign, and abbreviates instead of '+$…' on a phone.
 *
 * jsdom does no layout, so the viewport is sized by hand and the virtual
 * scroller told which months to render, as in the component's main spec.
 */
describe('LibGridCalendarComponent (focus never moves the month)', () => {
    afterEach(() => vi.restoreAllMocks());

    /** August–September 2026 in range; July and October are buffer months. */
    async function rangeFixture(): Promise<ComponentFixture<LibGridCalendarComponent>> {
        TestBed.configureTestingModule({ imports: [LibGridCalendarComponent] });
        const fixture = TestBed.createComponent(LibGridCalendarComponent);
        fixture.componentRef.setInput('selectionMode', 'multi');
        fixture.componentRef.setInput('fitMonth', true);
        fixture.componentRef.setInput('dateRangeStart', new Date(2026, 7, 1));
        fixture.componentRef.setInput('dateRangeEnd', new Date(2026, 8, 30));
        fixture.componentRef.setInput('bufferMonths', 1);
        fixture.detectChanges();
        const viewport = fixture.debugElement.query(By.directive(CdkVirtualScrollViewport))
            .componentInstance as CdkVirtualScrollViewport;
        viewport.setRenderedRange({ start: 0, end: 4 });
        // Let the initial scroll's animation frames run out first: jsdom's
        // viewport never scrolls, so they report the block at offset 0.
        await settle(fixture);
        await new Promise(resolve => setTimeout(resolve, 100));
        fixture.componentInstance.currentVisibleMonth.set(new Date(2026, 7, 1));
        await settle(fixture);
        return fixture;
    }

    async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
        for (let i = 0; i < 2; i++) {
            fixture.detectChanges();
            await fixture.whenStable();
        }
    }

    /**
     * What Tab can reach, in document order: an element with a non-negative
     * tabindex (or a native control at its default 0) that is not disabled
     * and not inside an inert subtree.
     */
    function tabStops(root: HTMLElement): HTMLElement[] {
        return Array.from(root.querySelectorAll<HTMLElement>('button, [tabindex]')).filter(
            el =>
                el.tabIndex >= 0 &&
                !(el as HTMLButtonElement).disabled &&
                el.closest('[inert]') === null,
        );
    }

    const monthOf = (el: Element): string | null =>
        el.closest('[data-month-key]')?.getAttribute('data-month-key') ?? null;

    it('puts only the month on screen in the Tab order: buffers are inert, other months skipped', async () => {
        const fixture = await rangeFixture();
        const host = fixture.nativeElement as HTMLElement;
        const block = (key: string) => host.querySelector<HTMLElement>(`[data-month-key="${key}"]`)!;
        expect(block('2026-07').hasAttribute('inert')).toBe(true);
        expect(block('2026-10').hasAttribute('inert')).toBe(true);
        expect(block('2026-08').hasAttribute('inert')).toBe(false);
        expect(block('2026-09').hasAttribute('inert')).toBe(false);

        // Tab from "Go to today" lands on August — the month on screen —
        // and on nothing in July, rendered above it.
        const stops = tabStops(host);
        const today = host.querySelector<HTMLElement>('[aria-label="Go to today"]')!;
        const afterToday = stops[stops.indexOf(today) + 1];
        expect(monthOf(afterToday)).toBe('2026-08');
        expect(afterToday.classList.contains('day-button')).toBe(true);

        // One stop in the whole grid: September's days are reachable by the
        // arrow keys, not by Tab, so Tab out of August leaves the calendar.
        const gridStops = stops.filter(el => monthOf(el) !== null);
        expect(gridStops).toEqual([afterToday]);
        const september = Array.from(block('2026-09').querySelectorAll<HTMLElement>('.day-button'));
        expect(september.length).toBeGreaterThan(27);
        expect(september.every(button => button.tabIndex === -1)).toBe(true);
    });

    it('does not change the month, or report one, when a day takes focus', async () => {
        const fixture = await rangeFixture();
        const calendar = fixture.componentInstance;
        const host = fixture.nativeElement as HTMLElement;
        const reported = vi.fn();
        calendar.visibleRangeChange.subscribe(reported);
        const selection = vi.fn();
        calendar.selectionChange.subscribe(selection);
        const activated = vi.fn();
        calendar.dayActivate.subscribe(activated);

        const stop = tabStops(host).find(el => monthOf(el) === '2026-08')!;
        stop.focus();
        await settle(fixture);
        expect(document.activeElement).toBe(stop);

        expect(calendar.currentVisibleMonth().getMonth()).toBe(7);
        expect(reported).not.toHaveBeenCalled();
        expect(selection).not.toHaveBeenCalled();
        expect(activated).not.toHaveBeenCalled();
        expect(calendar.selectedKeys().size).toBe(0);
    });

    /**
     * The same symptom without a key pressed: on opening, the viewport sits
     * at the top — on the buffer month — for the two frames before the
     * calendar lands on its range, and the scroller reported that month.
     * The page then loaded October as the period. Nothing the scroller says
     * before the landing is a month on screen.
     */
    it('reports no month from the scroller until it has landed on the range', async () => {
        TestBed.configureTestingModule({ imports: [LibGridCalendarComponent] });
        const fixture = TestBed.createComponent(LibGridCalendarComponent);
        const calendar = fixture.componentInstance;
        const reported: string[] = [];
        calendar.visibleRangeChange.subscribe(e =>
            reported.push(`${e.startMonth.getFullYear()}-${e.startMonth.getMonth() + 1}`),
        );
        fixture.componentRef.setInput('dateRangeStart', new Date(2026, 7, 1));
        fixture.componentRef.setInput('dateRangeEnd', new Date(2026, 8, 30));
        fixture.componentRef.setInput('bufferMonths', 1);
        fixture.detectChanges();
        const scroller = calendar['virtualScrollDirective']()!._scrollStrategy as unknown as {
            _scrolledIndexChange$: { next(index: number): void };
        };
        // The viewport hands the strategy's index on in a microtask.
        const scrollerSays = async (index: number): Promise<void> => {
            scroller._scrolledIndexChange$.next(index);
            await Promise.resolve();
            await settle(fixture);
        };

        // Before the landing: the block at the top is July, the buffer.
        await scrollerSays(0);
        expect(calendar.isReady()).toBe(false);
        expect(calendar.currentVisibleMonth().getMonth()).toBe(7);

        // The landing is four animation frames after the first render.
        for (let i = 0; i < 20 && !calendar.isReady(); i++) {
            await new Promise(resolve => setTimeout(resolve, 50));
        }
        expect(calendar.isReady()).toBe(true);

        // Landed: the scroller is the user's again.
        await scrollerSays(2);
        expect(calendar.currentVisibleMonth().getMonth()).toBe(8);
        expect(reported).not.toContain('2026-7');
        expect(reported).toEqual(['2026-8', '2026-9']);
    });

    it('moves the stop with the month on screen, and never leaves the grid without one', async () => {
        const fixture = await rangeFixture();
        const calendar = fixture.componentInstance;
        const host = fixture.nativeElement as HTMLElement;
        const gridStopMonths = () =>
            tabStops(host)
                .map(monthOf)
                .filter(key => key !== null);

        // The header's Next month (activation) shows September: the stop follows.
        calendar.nextMonth();
        await settle(fixture);
        expect(gridStopMonths()).toEqual(['2026-09']);

        // Scrolled onto a buffer month, nothing in it can take focus, so the
        // nearest month in range keeps the stop.
        calendar.currentVisibleMonth.set(new Date(2026, 9, 1));
        await settle(fixture);
        expect(gridStopMonths()).toEqual(['2026-09']);
        calendar.currentVisibleMonth.set(new Date(2026, 6, 1));
        await settle(fixture);
        expect(gridStopMonths()).toEqual(['2026-08']);
    });
});

describe('LibGridCalendarComponent (one sign per figure)', () => {
    afterEach(() => vi.restoreAllMocks());

    const day = (inflow: number, outflow: number, count = 2): CalendarDayData =>
        ({ inflow, outflow, count }) as CalendarDayData;

    /** August 2026 with a day for each case, sized like `clientWidth` × `clientHeight`. */
    async function amountsFixture(clientWidth: number, clientHeight: number) {
        TestBed.configureTestingModule({ imports: [LibGridCalendarComponent] });
        const fixture = TestBed.createComponent(LibGridCalendarComponent);
        fixture.componentRef.setInput('fitMonth', true);
        fixture.componentRef.setInput('dateRangeStart', new Date(2026, 7, 1));
        fixture.componentRef.setInput('dateRangeEnd', new Date(2026, 7, 31));
        fixture.componentRef.setInput(
            'dayData',
            new Map<string, CalendarDayData>([
                // Payday less two purchases: nets +$3,243.
                ['2026-08-01', day(4000, 757, 3)],
                ['2026-08-03', day(50, 80)],
                ['2026-08-04', day(100, 100)],
                ['2026-08-05', day(0, 120.4, 1)],
                ['2026-08-06', day(2450, 0, 1)],
                ['2026-08-07', day(12_480, 0, 1)],
            ]),
        );
        fixture.detectChanges();
        const calendar = fixture.componentInstance;
        const element = calendar['virtualViewport']()!.getElementRef().nativeElement;
        Object.defineProperty(element, 'clientWidth', { configurable: true, value: clientWidth });
        Object.defineProperty(element, 'clientHeight', { configurable: true, value: clientHeight });
        calendar['calculateHeightsFromWidth']();
        const viewport = fixture.debugElement.query(By.directive(CdkVirtualScrollViewport))
            .componentInstance as CdkVirtualScrollViewport;
        viewport.setRenderedRange({ start: 0, end: 3 });
        for (let i = 0; i < 2; i++) {
            fixture.detectChanges();
            await fixture.whenStable();
        }
        const host = fixture.nativeElement as HTMLElement;
        const amounts = (key: string): HTMLElement[] =>
            Array.from(
                host.querySelectorAll<HTMLElement>(`[data-date-key="${key}"] .day-data > span`),
            );
        const text = (key: string): string[] => amounts(key).map(el => el.textContent!.trim());
        return { calendar, host, amounts, text };
    }

    it('shows a net with one sign and no arrow on the one-line rung', async () => {
        // 900 × 164: rows held at the 48px floor, one line per day, and a
        // 125px column — room for every figure in full.
        const { text, amounts, host } = await amountsFixture(900, 164);
        expect(text('2026-08-01')).toEqual(['+$3,243']);
        expect(amounts('2026-08-01')[0].classList).toContain('day-net--up');
        expect(text('2026-08-03')).toEqual(['−$30']);
        expect(amounts('2026-08-03')[0].classList).toContain('day-net--down');
        // A zero net went neither way: no sign and no direction color.
        expect(text('2026-08-04')).toEqual(['$0']);
        expect(amounts('2026-08-04')[0].className).toBe('day-net');
        // One kind only: that kind, with its own sign.
        expect(text('2026-08-05')).toEqual(['−$120']);
        expect(text('2026-08-06')).toEqual(['+$2,450']);
        expect(host.querySelector('.day-net-arrow, .day-data lib-icon')).toBeNull();
        expect(host.querySelector('.day-data')!.textContent).not.toMatch(/[±↑↓]/);
    });

    it('keeps the sign on both lines of the two-line rung', async () => {
        // 1100 × 600: 88px rows, two lines.
        const { text } = await amountsFixture(1100, 600);
        expect(text('2026-08-01')).toEqual(['+$4,000', '−$757']);
        expect(text('2026-08-03')).toEqual(['+$50', '−$80']);
    });

    /**
     * A 390px phone at jsdom's 16px root: 52px columns cap the rows on the
     * one-line rung, a 15.6px line in 38px of room. Every figure keeps its
     * sign and its number: abbreviated, then without the symbol, then set
     * smaller. The 2026-11-04 review found '−$…' for a 3-digit spend: it is
     * as long compact as in full, so it is the symbol that goes.
     */
    it('abbreviates, drops the symbol, then sets smaller on a phone — never cuts', async () => {
        const { text, amounts, calendar } = await amountsFixture(390, 844);
        const [august] = calendar.monthBlocks();
        expect(calendar['fitCompact'](august)).toBe(true);
        expect(text('2026-08-01')).toEqual(['+3K']);
        expect(text('2026-08-06')).toEqual(['+2K']);
        // A 3-digit spend: whole, without its symbol.
        expect(text('2026-08-05')).toEqual(['−120']);
        // Small figures fit as they are.
        expect(text('2026-08-03')).toEqual(['−$30']);
        // Too wide even bare: the same text, set smaller.
        expect(text('2026-08-07')).toEqual(['+12K']);
        const twelve = amounts('2026-08-07')[0];
        expect(parseFloat(twelve.style.fontSize)).toBeLessThan(1);
        expect(twelve.style.fontSize).toMatch(/em$/);
        expect(amounts('2026-08-05')[0].style.fontSize).toBe('');
    });

    it('keeps every figure in full in the accessible name', async () => {
        const { host } = await amountsFixture(390, 844);
        const label = host.querySelector('[data-date-key="2026-08-01"]')!.getAttribute('aria-label')!;
        expect(label).toContain('In +$4,000');
        expect(label).toContain('Out −$757');
        expect(label).toContain('Net +$3,243');
    });

    /**
     * WCAG 2.5.3, label in name (axe label-content-name-mismatch): a speech
     * user says what the day shows, so the name starts with it word for word,
     * the shortened figures ('+3K', '−120') included; the full breakdown
     * follows. The visible words are separated by real spaces in the DOM, as
     * the name separates them.
     */
    it('starts each day’s name with exactly the text it shows', async () => {
        const { host } = await amountsFixture(390, 844);
        const shown = (day: HTMLElement): string => day.textContent!.replace(/\s+/g, ' ').trim();
        const sanitize = (text: string): string =>
            text.replace(/[,+$]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

        const august1 = host.querySelector<HTMLElement>('[data-date-key="2026-08-01"]')!;
        expect(shown(august1)).toBe('1 +3K');
        expect(august1.getAttribute('aria-label')).toMatch(/^1 \+3K, .*In \+\$4,000/);

        const august5 = host.querySelector<HTMLElement>('[data-date-key="2026-08-05"]')!;
        expect(shown(august5)).toBe('5 −120');
        expect(august5.getAttribute('aria-label')).toMatch(/^5 −120, /);

        for (const day of Array.from(host.querySelectorAll<HTMLElement>('button.day-button'))) {
            const label = day.getAttribute('aria-label');
            if (!label) continue;
            expect(sanitize(label), `${label} names "${shown(day)}"`).toContain(sanitize(shown(day)));
        }
    });

    it('keeps the plain date for a day that shows only its number', async () => {
        const { host } = await amountsFixture(390, 844);
        const empty = host.querySelector<HTMLElement>('[data-date-key="2026-08-02"]')!;
        expect(empty.textContent!.trim()).toBe('2');
        expect(empty.getAttribute('aria-label')).not.toMatch(/^2 /);
    });
});
