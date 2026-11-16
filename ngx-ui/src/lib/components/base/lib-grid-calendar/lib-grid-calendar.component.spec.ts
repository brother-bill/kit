import { Component, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { By } from '@angular/platform-browser';
import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { LibUiScaleService } from '../../../services/ui-scale/lib-ui-scale.service';
import { LibGridCalendarComponent } from './lib-grid-calendar.component';
import type { CalendarDayCell, CalendarDayContextMenuEvent } from './lib-grid-calendar.types';

/**
 * `(dayContextMenu)`: a right-click, Shift+F10 or the ContextMenu key on a
 * day asks the consumer for a menu.
 *
 * Driven through the cell handlers the template binds, not by clicking a
 * rendered day: the month grid lives in a CDK virtual scroller that measures
 * its viewport, and jsdom's is zero pixels tall, so the day buttons a click
 * would need are not reliably in the DOM here. The button each event comes
 * from is a real, attached element, because the event hands it to the
 * consumer as the menu's anchor and focus-return target.
 */

@Component({
    standalone: true,
    imports: [LibGridCalendarComponent],
    template: `<lib-grid-calendar (dayContextMenu)="events.push($event)" />`,
})
class ListeningHost {
    readonly calendar = viewChild.required(LibGridCalendarComponent);
    readonly events: CalendarDayContextMenuEvent[] = [];
}

@Component({
    standalone: true,
    imports: [LibGridCalendarComponent],
    template: `<lib-grid-calendar />`,
})
class SilentHost {
    readonly calendar = viewChild.required(LibGridCalendarComponent);
}

const DATE = new Date(2026, 8, 14);

const cell = (over: Partial<CalendarDayCell> = {}): CalendarDayCell => ({
    date: DATE,
    day: 14,
    month: 8,
    year: 2026,
    isToday: false,
    isSelected: false,
    isEmpty: false,
    isPreviousMonth: false,
    isNextMonth: false,
    ariaLabel: 'September 14',
    dateKey: '2026-09-14',
    ...over,
});

/** A day button with a child span, so `closest('button')` has work to do. */
function dayButton(): { button: HTMLButtonElement; inner: HTMLSpanElement } {
    const button = document.createElement('button');
    button.className = 'day-button';
    const inner = document.createElement('span');
    button.appendChild(inner);
    document.body.appendChild(button);
    return { button, inner };
}

function rightClick(target: HTMLElement, x = 120, y = 240): MouseEvent {
    const event = new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        button: 2,
        clientX: x,
        clientY: y,
    });
    target.dispatchEvent(event);
    return event;
}

function key(target: HTMLElement, init: KeyboardEventInit): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
}

function listening() {
    TestBed.configureTestingModule({ imports: [ListeningHost] });
    const fixture = TestBed.createComponent(ListeningHost);
    fixture.detectChanges();
    return { host: fixture.componentInstance, calendar: fixture.componentInstance.calendar() };
}

describe('LibGridCalendarComponent (dayContextMenu)', () => {
    afterEach(() => {
        document.body.querySelectorAll('.day-button').forEach(b => b.remove());
    });

    it('emits on right-click with the day, its button and the pointer, and takes the native menu away', () => {
        const { host, calendar } = listening();
        const { button, inner } = dayButton();

        const event = rightClick(inner);
        calendar.onDayContextMenu(cell(), event);

        expect(event.defaultPrevented).toBe(true);
        expect(host.events).toHaveLength(1);
        const [emitted] = host.events;
        expect(emitted.dateKey).toBe('2026-09-14');
        expect(emitted.date).toBe(DATE);
        expect(emitted.element).toBe(button);
        expect(emitted.point).toEqual({ x: 120, y: 240 });
        expect(emitted.event).toBe(event);
    });

    it.each([
        ['Shift+F10', { key: 'F10', shiftKey: true }],
        ['the ContextMenu key', { key: 'ContextMenu' }],
    ])('emits on %s with no pointer — the menu belongs at the cell', (_name, init) => {
        const { host, calendar } = listening();
        const { button } = dayButton();

        const event = key(button, init);
        calendar.onDayKeydown(cell(), event);

        expect(event.defaultPrevented).toBe(true);
        expect(host.events).toHaveLength(1);
        expect(host.events[0].point).toBeNull();
        expect(host.events[0].element).toBe(button);
    });

    it('swallows the contextmenu event the same key press fires afterwards', () => {
        const { host, calendar } = listening();
        const { button } = dayButton();

        calendar.onDayKeydown(cell(), key(button, { key: 'ContextMenu' }));
        const echo = rightClick(button, 0, 0);
        calendar.onDayContextMenu(cell(), echo);

        // One menu, and no native one on top of it.
        expect(host.events).toHaveLength(1);
        expect(echo.defaultPrevented).toBe(true);
    });

    it('ignores other keys, F10 without Shift included', () => {
        const { host, calendar } = listening();
        const { button } = dayButton();

        for (const init of [
            { key: 'F10' },
            { key: 'Enter' },
            { key: 'ArrowDown', shiftKey: true },
        ]) {
            const event = key(button, init);
            calendar.onDayKeydown(cell(), event);
            expect(event.defaultPrevented).toBe(false);
        }
        expect(host.events).toHaveLength(0);
    });

    it('does nothing for an empty padding cell', () => {
        const { host, calendar } = listening();
        const { button } = dayButton();

        const event = rightClick(button);
        calendar.onDayContextMenu(cell({ isEmpty: true }), event);

        expect(event.defaultPrevented).toBe(false);
        expect(host.events).toHaveLength(0);
    });

    it('leaves the browser menu alone when nobody is listening', () => {
        TestBed.configureTestingModule({ imports: [SilentHost] });
        const fixture = TestBed.createComponent(SilentHost);
        fixture.detectChanges();
        const calendar = fixture.componentInstance.calendar();
        const { button } = dayButton();

        const click = rightClick(button);
        calendar.onDayContextMenu(cell(), click);
        const press = key(button, { key: 'ContextMenu' });
        calendar.onDayKeydown(cell(), press);

        expect(click.defaultPrevented).toBe(false);
        expect(press.defaultPrevented).toBe(false);
    });
});

// jsdom needs an explicit rendered range, not sleeps or a fake clock.
describe('LibGridCalendarComponent (selection and fit sizing)', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    function calendarFixture(fitMonth = false) {
        TestBed.configureTestingModule({ imports: [LibGridCalendarComponent] });
        const fixture = TestBed.createComponent(LibGridCalendarComponent);
        fixture.componentRef.setInput('selectionMode', 'multi');
        fixture.componentRef.setInput('fitMonth', fitMonth);
        fixture.componentRef.setInput('dateRangeStart', new Date(2026, 7, 1));
        fixture.componentRef.setInput('dateRangeEnd', new Date(2026, 8, 30));
        fixture.componentRef.setInput('bufferMonths', 1);
        fixture.detectChanges();
        return fixture;
    }

    it('selects once through decoration, Enter and Space, and leaves buffer days disabled', async () => {
        const fixture = calendarFixture();
        const calendar = fixture.componentInstance;
        fixture.componentRef.setInput('indeterminateKeys', new Set(['2026-08-12']));
        const viewport = fixture.debugElement.query(By.directive(CdkVirtualScrollViewport))
            .componentInstance as CdkVirtualScrollViewport;
        viewport.setRenderedRange({ start: 0, end: 4 });
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        const button = fixture.nativeElement.querySelector(
            '[data-date-key="2026-08-12"]',
        ) as HTMLButtonElement;
        expect(button).toBeTruthy();
        expect(button.querySelector('input, button, select, textarea, [tabindex]')).toBeNull();
        expect(button.querySelector('.day-checkbox-dash')).toBeTruthy();
        const changes = vi.fn();
        calendar.selectionChange.subscribe(changes);
        button.querySelector<HTMLElement>('.day-checkbox')!.click();
        fixture.detectChanges();
        expect(changes).toHaveBeenCalledTimes(1);
        expect(calendar.selectedKeys()).toEqual(new Set(['2026-08-12']));
        expect(button.getAttribute('aria-pressed')).toBe('true');
        expect(button.querySelector('.day-checkbox--checked')).toBeTruthy();
        fixture.componentRef.setInput('indeterminateKeys', new Set());
        fixture.detectChanges();
        expect(button.querySelector('.day-checkbox-dash')).toBeNull();
        expect(button.querySelector('.day-checkbox lib-icon')).toBeTruthy();
        for (const key of ['Enter', ' ']) {
            const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
            button.dispatchEvent(event);
            expect(event.defaultPrevented).toBe(true);
        }
        expect(changes).toHaveBeenCalledTimes(3);
        const buffer = fixture.nativeElement.querySelector(
            '[data-date-key="2026-07-12"]',
        ) as HTMLButtonElement;
        expect(buffer.disabled).toBe(true);
        buffer.querySelector<HTMLElement>('.day-checkbox')!.click();
        expect(changes).toHaveBeenCalledTimes(3);
    });

    it('preserves modifier ranges and toggles through the day path', () => {
        const calendar = calendarFixture().componentInstance;
        const changes = vi.fn();
        calendar.selectionChange.subscribe(changes);
        const activate = vi.fn();
        calendar.dayActivate.subscribe(activate);
        calendar.onDayCellInteraction(cell(), new MouseEvent('click', { ctrlKey: true }));
        calendar.onDayCellInteraction(
            cell({ day: 16, dateKey: '2026-09-16' }),
            new MouseEvent('click', { shiftKey: true }),
        );
        expect(calendar.selectedKeys()).toEqual(
            new Set(['2026-09-14', '2026-09-15', '2026-09-16']),
        );
        calendar.onDayCellInteraction(cell(), new MouseEvent('click', { metaKey: true }));
        expect(calendar.selectedKeys().has('2026-09-14')).toBe(false);
        expect(changes).toHaveBeenCalledTimes(3);
        expect(activate).not.toHaveBeenCalled();
    });

    it('emits a drag range once and suppresses the following indicator click', () => {
        const fixture = calendarFixture();
        const calendar = fixture.componentInstance;
        const host = fixture.nativeElement as HTMLElement;
        const start = dayButton();
        const end = dayButton();
        start.button.dataset['dateKey'] = '2026-09-14';
        end.button.dataset['dateKey'] = '2026-09-16';
        host.append(start.button, end.button);
        host.setPointerCapture = vi.fn();
        host.hasPointerCapture = vi.fn(() => true);
        host.releasePointerCapture = vi.fn();
        // jsdom has no hit testing; supply the element the pointer moved over.
        Object.defineProperty(document, 'elementFromPoint', {
            configurable: true,
            value: () => end.inner,
        });
        const changes = vi.fn();
        calendar.selectionChange.subscribe(changes);
        end.button.addEventListener('click', event => calendar.onDayCellInteraction(cell(), event));
        try {
            start.inner.dispatchEvent(
                new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 0, clientY: 0 }),
            );
            end.inner.dispatchEvent(
                new MouseEvent('pointermove', {
                    bubbles: true,
                    buttons: 1,
                    clientX: 20,
                    clientY: 20,
                }),
            );
            end.inner.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
            expect(calendar.selectedKeys()).toEqual(
                new Set(['2026-09-14', '2026-09-15', '2026-09-16']),
            );
            end.inner.click();
            expect(changes).toHaveBeenCalledTimes(1);
        } finally {
            Reflect.deleteProperty(document, 'elementFromPoint');
        }
    });

    /**
     * Fit mode: six rows share the viewport's height under the month header,
     * floored at 3rem (48px at the 16px root jsdom reports) and capped at a
     * column — the viewport's clientWidth less the wrapper's 1.5rem of
     * padding, a seventh, floored. The rungs follow the row.
     */
    const fitColumn = (clientWidth: number): number => Math.floor((clientWidth - 1.5 * 16) / 7);
    const fitRow = (clientWidth: number, clientHeight: number, header: number): number =>
        Math.min(fitColumn(clientWidth), Math.max(48, Math.floor((clientHeight - header) / 6)));

    function fitFixture(clientWidth: number, clientHeight: number) {
        const fixture = calendarFixture(true);
        const calendar = fixture.componentInstance;
        const element = calendar['virtualViewport']()!.getElementRef().nativeElement;
        Object.defineProperty(element, 'clientHeight', { configurable: true, value: clientHeight });
        Object.defineProperty(element, 'clientWidth', { configurable: true, value: clientWidth });
        calendar['calculateHeightsFromWidth']();
        return { fixture, calendar, element };
    }

    // [width, height, row, compact, tiny, roomy]. With the 69px header
    // estimate: a short 900px-wide viewport is held at the 48px floor; a
    // 1100 × 600 laptop shares 88px rows (two lines, not roomy); a tall one
    // is capped at the column (125px, roomy); a 390px phone is capped at its
    // 52px column however tall, and a short phone floors at 48; a 2200px
    // monitor 480px tall gets 68px rows (one line) — wider than tall.
    it.each([
        [900, 164, 48, true, false, false],
        [1100, 600, 88, false, false, false],
        [900, 2000, 125, false, false, true],
        [390, 844, 52, true, false, false],
        [390, 300, 48, true, false, false],
        [2200, 480, 68, true, false, false],
        [2200, 1400, 221, false, false, true],
    ])(
        'shares a %ipx × %ipx viewport between six rows of %ipx, never taller than a column',
        (width, height, row, compact, tiny, roomy) => {
            const { calendar } = fitFixture(width, height);
            const months = calendar.monthBlocks().filter(month => !month.isBuffer);
            expect(months.map(month => month.weeks.length)).toEqual([6, 5]);
            // No header rendered yet in jsdom's zero-size layout: the rem
            // estimate stands in, rounded up.
            const header = Math.ceil(4.3 * 16);
            expect(calendar['fitHeaderHeight']()).toBe(header);
            expect(fitRow(width, height, header)).toBe(row);
            expect(row).toBeLessThanOrEqual(fitColumn(width));
            for (const month of months) {
                expect(calendar['fitRowHeight'](month)).toBe(row);
                expect(calendar['fitBlockHeight'](month)).toBe(header + month.weeks.length * row);
                expect(calendar['fitCompact'](month)).toBe(compact);
                expect(calendar['fitTiny'](month)).toBe(tiny);
                expect(calendar['fitRoomy'](month)).toBe(roomy);
            }
            // The whole six-week month is on screen unless the floor held
            // the rows up.
            if (row > 48) expect(header + 6 * row).toBeLessThanOrEqual(height);
            // And the strategy scrolls by the same numbers.
            const directive = calendar['virtualScrollDirective']()!;
            const [six, five] = months;
            const sixIndex = calendar.monthBlocks().indexOf(six);
            expect(directive.getMonthHeight(sixIndex)).toBe(header + 6 * row);
            expect(directive.getMonthHeight(sixIndex + 1)).toBe(header + 5 * row);
            expect(directive.getOffsetForIndex(sixIndex + 1) - directive.getOffsetForIndex(sixIndex)).toBe(
                header + 6 * row,
            );
            expect(five.weeks.length).toBe(5);
        },
    );

    it('measures the rendered month header instead of trusting the input', async () => {
        const { fixture, calendar, element } = fitFixture(900, 600);
        const viewport = fixture.debugElement.query(By.directive(CdkVirtualScrollViewport))
            .componentInstance as CdkVirtualScrollViewport;
        viewport.setRenderedRange({ start: 0, end: 4 });
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        const block = element.querySelector<HTMLElement>('.month-block')!;
        const grid = block.querySelector<HTMLElement>('.month-grid')!;
        const rect = (top: number): DOMRect =>
            ({ top, bottom: top, left: 0, right: 0, width: 0, height: 0, x: 0, y: top }) as DOMRect;
        vi.spyOn(block, 'getBoundingClientRect').mockReturnValue(rect(100));
        vi.spyOn(grid, 'getBoundingClientRect').mockReturnValue(rect(171.5));

        calendar['calculateHeightsFromWidth']();

        // The measured header is what the height is shared under: (600 − 72) / 6.
        const cell = fitRow(900, 600, 72);
        expect(cell).toBe(88);
        expect(calendar['fitHeaderHeight']()).toBe(72);
        const [six] = calendar.monthBlocks().filter(month => !month.isBuffer);
        expect(calendar['fitBlockHeight'](six)).toBe(72 + 6 * cell);
        expect(calendar['monthHeaderHeight']()).toBe(56);
        fixture.detectChanges();
        expect(block.style.getPropertyValue('--calendar-fit-block-height')).toBe(`${72 + 5 * cell}px`);
        expect(block.style.getPropertyValue('--calendar-fit-row-height')).toBe(`${cell}px`);
    });

    /**
     * July (5 weeks, buffer), August (6), September (5), October (5, buffer)
     * 2026 at 900px: blocks of 694 / 819 / 694 / 694 px. The month under the
     * viewport's middle is read off the strategy's per-month offsets, and
     * the snap lands its header at the top — unless the block is taller
     * than the viewport, when it stands down rather than pull the bottom
     * rows back out of reach.
     */
    it('resolves the visible month and the snap across a six-week then a five-week month', () => {
        const { calendar } = fitFixture(900, 1000);
        const directive = calendar['virtualScrollDirective']()!;
        const viewport = calendar['virtualViewport']()!;
        const header = Math.ceil(4.3 * 16);
        // Tall enough that the column caps the row.
        const cell = fitRow(900, 1000, header);
        expect(cell).toBe(fitColumn(900));
        const six = header + 6 * cell;
        const five = header + 5 * cell;
        expect(calendar.monthBlocks().map(month => month.weeks.length)).toEqual([5, 6, 5, 5]);
        expect([0, 1, 2, 3].map(i => directive.getOffsetForIndex(i))).toEqual([
            0,
            five,
            five + six,
            five + six + five,
        ]);
        calendar.isReady.set(true);
        const scrollToIndex = vi.spyOn(directive, 'scrollToIndex').mockImplementation(() => undefined);
        let offset = 0;
        let size = 1000;
        vi.spyOn(viewport, 'measureScrollOffset').mockImplementation(() => offset);
        vi.spyOn(viewport, 'getViewportSize').mockImplementation(() => size);
        const monthKey = (): string =>
            `${calendar.currentVisibleMonth().getFullYear()}-${calendar.currentVisibleMonth().getMonth() + 1}`;

        // Middle of a 1000px viewport at offset 700 is 1200: inside August
        // (694..1513). August fits (819 ≤ 1000), so the snap takes it to 694.
        offset = 700;
        calendar['snapToMonth']();
        expect(monthKey()).toBe('2026-8');
        expect(scrollToIndex).toHaveBeenLastCalledWith(1, 'smooth');

        // Scrolled on into September (1513..2207): a five-week block, its own
        // edge, not a multiple of a fixed block height.
        offset = five + six - 300;
        calendar['snapToMonth']();
        expect(monthKey()).toBe('2026-9');
        expect(scrollToIndex).toHaveBeenLastCalledWith(2, 'smooth');

        // Already on September's edge: nothing to do.
        scrollToIndex.mockClear();
        offset = five + six;
        calendar['snapToMonth']();
        expect(monthKey()).toBe('2026-9');
        expect(scrollToIndex).not.toHaveBeenCalled();

        // A 600px viewport is shorter than every block: the label still
        // follows the middle, the snap stands down and the viewport stays put.
        size = 600;
        offset = 900;
        calendar['snapToMonth']();
        expect(monthKey()).toBe('2026-8');
        expect(scrollToIndex).not.toHaveBeenCalled();
        offset = five + six + 100;
        calendar['snapToMonth']();
        expect(monthKey()).toBe('2026-9');
        expect(scrollToIndex).not.toHaveBeenCalled();
    });

    it('moves focus from the fifth week into the sixth with ArrowDown, and on into the next month', async () => {
        const fixture = calendarFixture(true);
        const viewport = fixture.debugElement.query(By.directive(CdkVirtualScrollViewport))
            .componentInstance as CdkVirtualScrollViewport;
        viewport.setRenderedRange({ start: 0, end: 4 });
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;
        const august = host.querySelector<HTMLElement>('[data-month-key="2026-08"]')!;
        expect(august.querySelectorAll('tr').length).toBe(6);
        const day = (key: string): HTMLButtonElement =>
            host.querySelector<HTMLButtonElement>(`[data-date-key="${key}"]`)!;
        const arrowDown = async (from: HTMLElement): Promise<void> => {
            from.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
            );
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();
        };

        // Sunday the 23rd, week five; below it Sunday the 30th, week six.
        day('2026-08-23').focus();
        expect(document.activeElement).toBe(day('2026-08-23'));
        await arrowDown(day('2026-08-23'));
        expect(document.activeElement).toBe(day('2026-08-30'));

        // The sixth week is the last: ArrowDown leaves the month for the
        // same weekday in September's first week.
        await arrowDown(day('2026-08-30'));
        expect(document.activeElement).toBe(day('2026-09-06'));
    });
});


/**
 * The root font size, followed without a resize. A scale preference change
 * moves `LibUiScaleService.rootFontPx` and nothing else: no viewport changes
 * size, so the ResizeObserver never fires. jsdom resolves no root font size,
 * so the service's figure is the root here, as it is under SSR.
 */
describe('LibGridCalendarComponent (root font size)', () => {
    /** Stands in for `LibUiScaleService`: the calendar reads only `rootFontPx`. */
    const rootFontPx = signal(16);
    let fixture: ComponentFixture<LibGridCalendarComponent>;
    let calendar: LibGridCalendarComponent;

    const settle = async (): Promise<void> => {
        for (let i = 0; i < 2; i++) {
            fixture.detectChanges();
            await fixture.whenStable();
        }
    };

    function create(fitMonth: boolean, clientWidth: number): HTMLElement {
        fixture = TestBed.createComponent(LibGridCalendarComponent);
        calendar = fixture.componentInstance;
        fixture.componentRef.setInput('fitMonth', fitMonth);
        fixture.componentRef.setInput('dateRangeStart', new Date(2026, 7, 1));
        fixture.componentRef.setInput('dateRangeEnd', new Date(2026, 8, 30));
        fixture.componentRef.setInput('bufferMonths', 1);
        fixture.detectChanges();
        const element = calendar['virtualViewport']()!.getElementRef().nativeElement;
        Object.defineProperty(element, 'clientWidth', { configurable: true, value: clientWidth });
        Object.defineProperty(element, 'clientHeight', { configurable: true, value: 800 });
        calendar['calculateHeightsFromWidth']();
        return element;
    }

    beforeEach(() => {
        rootFontPx.set(16);
        document.documentElement.style.fontSize = '';
        TestBed.configureTestingModule({
            imports: [LibGridCalendarComponent],
            providers: [{ provide: LibUiScaleService, useValue: { rootFontPx } }],
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        document.documentElement.style.fontSize = '';
    });

    /**
     * 700 × 800: tall enough that the column caps the row. At a 16px root
     * the row is (700 − 24) / 7 → 96px, exactly the 6rem roomy rung. At 20px (a 1.25 scale) the wrapper's 1.5rem is
     * 30px, the cell (700 − 30) / 7 → 95px, and the rungs are 120 / 100 / 60:
     * under 5rem, so compact — one line — and no longer roomy.
     */
    it('moves the fit thresholds, the cell and the header with the root, without a resize', async () => {
        create(true, 700);
        await settle();
        const [six, five] = calendar.monthBlocks().filter(month => !month.isBuffer);
        expect(calendar['fitRowSize']()).toBe(96);
        expect(calendar['fitHeaderHeight']()).toBe(Math.ceil(4.3 * 16));
        expect(calendar['fitRoomy'](six)).toBe(true);
        expect(calendar['fitCompact'](six)).toBe(false);

        rootFontPx.set(20);
        await settle();

        expect(calendar['fitRowSize']()).toBe(95);
        expect(calendar['fitHeaderHeight']()).toBe(Math.ceil(4.3 * 20));
        expect(calendar['fitRoomy'](six)).toBe(false);
        expect(calendar['fitCompact'](six)).toBe(true);
        expect(calendar['fitTiny'](six)).toBe(false);
        // The strategy scrolls by the same blocks the DOM draws.
        const directive = calendar['virtualScrollDirective']()!;
        const sixIndex = calendar.monthBlocks().indexOf(six);
        expect(directive.getMonthHeight(sixIndex)).toBe(86 + 6 * 95);
        expect(directive.getMonthHeight(sixIndex + 1)).toBe(86 + five.weeks.length * 95);
    });

    /**
     * Scrolling mode estimates unrendered months from the design header (56)
     * and month gap (32) at the live root, and sizes the row from the width
     * less the wrapper's rem paddings: at 20px a 5-week month is 70 + 5 × row
     * + 40, the row ⌈(908 − 8 − 20 − 10) / 7⌉ + 2 = 127.
     */
    it('lays the scrolling-mode design heights out at the root', async () => {
        create(false, 908);
        await settle();
        const directive = calendar['virtualScrollDirective']()!;
        const five = calendar.monthBlocks().findIndex(month => month.weeks.length === 5);
        expect(directive.getMonthHeight(five)).toBe(56 + 5 * 128 + 32);

        rootFontPx.set(20);
        await settle();

        expect(directive.rootFontPx).toBe(20);
        expect(directive.getMonthHeight(five)).toBe(70 + 5 * 127 + 40);
    });

    /**
     * Under a 16px root (material's 14px at scale 1, retro's 9.6px) the
     * header estimate keeps its px floor, but the month gap is the
     * stylesheet's bare 2rem — 28px at 14px, not 32 — or every measured block
     * sits 4px below where the browser draws it and the scroll jumps at each
     * month boundary. The row: ⌈(908 − 8 − 14 − 7) / 7⌉ + 2 = 128.
     */
    it('lays the month gap out as the bare rem the stylesheet draws, under a 16px root', async () => {
        rootFontPx.set(14);
        create(false, 908);
        await settle();
        const directive = calendar['virtualScrollDirective']()!;
        const five = calendar.monthBlocks().findIndex(month => month.weeks.length === 5);

        expect(directive.rootFontPx).toBe(14);
        expect(directive.getMonthHeight(five)).toBe(56 + 5 * 128 + 28);
    });

    it('keeps the last fit sizes in the strategy when the root changes on a zero-width host', async () => {
        const element = create(true, 700);
        await settle();
        const directive = calendar['virtualScrollDirective']()!;
        const six = calendar.monthBlocks().findIndex(month => month.weeks.length === 6);
        const header = Math.ceil(4.3 * 16);
        expect(directive.getMonthHeight(six)).toBe(header + 6 * 96);

        // A hidden tab: nothing to measure, so the blocks keep their sizes
        // rather than falling back to the design estimates.
        Object.defineProperty(element, 'clientWidth', { configurable: true, value: 0 });
        rootFontPx.set(20);
        await settle();

        expect(directive.rootFontPx).toBe(20);
        expect(calendar['fitRowSize']()).toBe(96);
        expect(directive.getMonthHeight(six)).toBe(header + 6 * 96);
    });

    it('keeps the month the header names in view when the root changes', async () => {
        create(true, 700);
        await settle();
        calendar.isReady.set(true);
        const september = calendar.monthBlocks().findIndex(month => month.monthKey === '2026-09');
        calendar.currentVisibleMonth.set(calendar.monthBlocks()[september].date);
        const scrollToIndex = vi
            .spyOn(calendar['virtualScrollDirective']()!, 'scrollToIndex')
            .mockImplementation(() => undefined);

        rootFontPx.set(18);
        await settle();

        expect(scrollToIndex).toHaveBeenCalledWith(september, 'auto');
    });

    it('prefers what the document resolves 1rem to over the service figure', async () => {
        create(true, 700);
        await settle();
        // A look that rebases <html> (material's 0.875rem) is in the measured
        // root and not in the service's figure: the document wins.
        document.documentElement.style.fontSize = '20px';
        rootFontPx.set(18);
        await settle();

        expect(calendar['fitRowSize']()).toBe(95);
        expect(calendar['virtualScrollDirective']()!.rootFontPx).toBe(20);
    });
});
