import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { By } from '@angular/platform-browser';
import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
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

    it.each([
        [744, true, false, false],
        [384, true, true, false],
        [164, true, true, false],
        [164, false, true, true],
    ])('fits five and six weeks at height %i (desktop: %s)', (height, desktop, compact, tiny) => {
        vi.stubGlobal(
            'matchMedia',
            vi.fn((query: string) => ({ matches: desktop, media: query })),
        );
        const calendar = calendarFixture(true).componentInstance;
        const element = calendar['virtualViewport']()!.getElementRef().nativeElement;
        Object.defineProperty(element, 'clientHeight', { configurable: true, value: height });
        Object.defineProperty(element, 'clientWidth', { configurable: true, value: 900 });
        calendar['calculateHeightsFromWidth']();
        const months = calendar.monthBlocks().filter(month => !month.isBuffer);
        expect(months.map(month => month.weeks.length)).toEqual([6, 5]);
        for (const month of months) {
            expect(calendar['fitCompact'](month)).toBe(compact);
            expect(calendar['fitTiny'](month)).toBe(tiny);
            if (desktop) expect(calendar['fitRowHeight'](month)).toBeGreaterThanOrEqual(48);
            if (height === 744) expect(calendar['fitRoomy'](month)).toBe(true);
        }
        if (height === 164 && desktop)
            expect(calendar['fitBlockHeight']()).toBeGreaterThan(height + 2);
        if (!desktop) expect(calendar['fitBlockHeight']()).toBe(height);
        expect(window.matchMedia).toHaveBeenCalledWith('(min-width: 64rem)');
    });
});
