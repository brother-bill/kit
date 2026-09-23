import { Component, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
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

        for (const init of [{ key: 'F10' }, { key: 'Enter' }, { key: 'ArrowDown', shiftKey: true }]) {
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
