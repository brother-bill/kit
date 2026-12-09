import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LibGamepadService } from '../../../services/gamepad/lib-gamepad.service';
import { LibGamepadButton } from '../../../services/gamepad/lib-gamepad.types';
import { LibGameButtonDirective } from '../lib-game-button/lib-game-button.directive';
import {
    LIB_GAME_DRAG_THRESHOLD_PX,
    type LibGameDragDelta,
    LibGameDragHandleDirective,
    type LibGameDragMode,
} from './lib-game-drag-handle.directive';

type Event_ = 'start' | ['move', LibGameDragDelta] | ['end', boolean];

@Component({
    standalone: true,
    imports: [LibGameButtonDirective, LibGameDragHandleDirective],
    template: `
        <div (keydown)="bubbled.push($event.key)">
            <button
                libGameBtn
                libGameDragHandle
                id="handle"
                [mode]="mode()"
                [disabled]="disabled()"
                (dragStart)="events.push('start')"
                (dragMove)="events.push(['move', $event])"
                (dragEnd)="events.push(['end', $event.committed])"></button>
            <button libGameBtn libGameDragHandle id="named" aria-label="Move chat"></button>
            <button libGameBtn id="elsewhere">Elsewhere</button>
        </div>
    `,
})
class HostComponent {
    readonly mode = signal<LibGameDragMode>('move');
    readonly disabled = signal(false);
    readonly events: Event_[] = [];
    readonly bubbled: string[] = [];
}

/** jsdom may lack a PointerEvent constructor; the directive reads only these fields. */
function pointer(type: string, init: { x?: number; y?: number; id?: number; button?: number } = {}): PointerEvent {
    const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: init.x ?? 0,
        clientY: init.y ?? 0,
        button: init.button ?? 0,
    });
    Object.defineProperties(event, {
        pointerId: { value: init.id ?? 1 },
        isPrimary: { value: true },
    });
    return event as PointerEvent;
}

function setup(configure: (host: HostComponent) => void = () => undefined, imports: unknown[] = []) {
    TestBed.configureTestingModule({ imports: [HostComponent, ...imports] });
    const fixture: ComponentFixture<HostComponent> = TestBed.createComponent(HostComponent);
    configure(fixture.componentInstance);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const handle = root.querySelector<HTMLButtonElement>('#handle')!;
    const host = fixture.componentInstance;
    const refresh = () => fixture.detectChanges();
    const key = (k: string, init: KeyboardEventInit = {}) => {
        const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
        handle.dispatchEvent(event);
        refresh();
        return event;
    };
    const press = (type: string, init?: Parameters<typeof pointer>[1]) => {
        handle.dispatchEvent(pointer(type, init));
        refresh();
    };
    /** A click as Enter, Space, a pad's A (through the app's focus handling) or a pointer delivers it. */
    const click = () => {
        handle.click();
        refresh();
    };
    const pad = TestBed.inject(LibGamepadService);
    /** A stubbed pad: an on-screen button, which goes through the same press path as hardware. */
    const tap = (button: number) => {
        pad.setVirtualButton(button, true);
        pad.setVirtualButton(button, false);
        refresh();
    };
    return { fixture, root, handle, host, events: host.events, key, press, click, pad, tap, refresh };
}

afterEach(() => vi.useRealTimers());

describe('LibGameDragHandleDirective — accessibility', () => {
    it('is a named toggle button listing the arrow keys, over the game button', () => {
        const { handle, root } = setup();
        expect(handle.classList).toContain('lib-game-btn');
        expect(handle.classList).toContain('lib-game-drag-handle');
        expect(handle.classList).toContain('lib-game-drag-handle--move');
        expect(handle.getAttribute('type')).toBe('button');
        expect(handle.getAttribute('aria-label')).toBe('Move panel');
        expect(handle.getAttribute('aria-pressed')).toBe('false');
        expect(handle.getAttribute('aria-keyshortcuts')).toBe('ArrowUp ArrowDown ArrowLeft ArrowRight');
        expect(handle.hasAttribute('aria-disabled')).toBe(false);
        // jsdom's CSS parser drops `touch-action` (unknown to it), so only
        // its sibling binding can be read back here.
        expect(handle.style.getPropertyValue('user-select')).toBe('none');
        expect(root.querySelector('#named')!.getAttribute('aria-label')).toBe('Move chat');
    });

    it('is named for resizing in resize mode', () => {
        const { handle } = setup(h => h.mode.set('resize'));
        expect(handle.getAttribute('aria-label')).toBe('Resize panel');
        expect(handle.classList).toContain('lib-game-drag-handle--resize');
    });

    it("names itself in the app's language, following a change", () => {
        const { handle, refresh } = setup(undefined, [TranslateModule.forRoot()]);
        const translate = TestBed.inject(TranslateService);
        translate.setTranslation('en', {});
        translate.setTranslation('es', { a11y: { move_panel: 'Mover panel' } });
        translate.use('en');
        refresh();
        expect(handle.getAttribute('aria-label')).toBe('Move panel');
        translate.use('es');
        refresh();
        expect(handle.getAttribute('aria-label')).toBe('Mover panel');
    });
});

describe('LibGameDragHandleDirective — pointer', () => {
    it('a press that does not pass the threshold stays a click: no drag, and the click grabs', () => {
        const { press, click, events, handle } = setup();
        press('pointerdown', { x: 10, y: 10 });
        press('pointermove', { x: 10 + LIB_GAME_DRAG_THRESHOLD_PX - 1, y: 10 });
        press('pointerup', { x: 10 + LIB_GAME_DRAG_THRESHOLD_PX - 1, y: 10 });
        expect(events).toEqual([]);
        click();
        expect(events).toEqual(['start']);
        expect(handle.getAttribute('aria-pressed')).toBe('true');
    });

    it('past the threshold it drags, reporting the total from the press, and the release commits without a toggle', () => {
        const { press, click, events, handle } = setup();
        press('pointerdown', { x: 10, y: 10 });
        press('pointermove', { x: 20, y: 15 });
        expect(handle.classList).toContain('lib-game-drag-handle--dragging');
        press('pointermove', { x: 40, y: 5 });
        press('pointerup', { x: 40, y: 5 });
        click(); // the click the browser fires after the release
        expect(events).toEqual(['start', ['move', { dx: 10, dy: 5 }], ['move', { dx: 30, dy: -5 }], ['end', true]]);
        expect(handle.getAttribute('aria-pressed')).toBe('false');
        expect(handle.classList).not.toContain('lib-game-drag-handle--dragging');
    });

    it('ignores another pointer and a secondary button', () => {
        const { press, events } = setup();
        press('pointerdown', { button: 2 });
        press('pointermove', { x: 50 });
        press('pointerdown', { id: 1 });
        press('pointermove', { id: 2, x: 50 });
        expect(events).toEqual([]);
    });

    it('a pointercancel cancels the drag', () => {
        const { press, events } = setup();
        press('pointerdown');
        press('pointermove', { x: 20 });
        press('pointercancel');
        expect(events).toEqual(['start', ['move', { dx: 20, dy: 0 }], ['end', false]]);
    });

    it('Escape cancels a pointer drag; the rest of that press is ignored', () => {
        const { press, key, click, events, host } = setup();
        press('pointerdown');
        press('pointermove', { x: 20 });
        const escape = key('Escape');
        press('pointermove', { x: 30 });
        press('pointerup', { x: 30 });
        click();
        expect(events).toEqual(['start', ['move', { dx: 20, dy: 0 }], ['end', false]]);
        expect(escape.defaultPrevented).toBe(true);
        expect(host.bubbled).toEqual([]);
    });

    it('blocks text selection only while pressed', () => {
        const { press } = setup();
        const select = () => {
            const event = new Event('selectstart', { cancelable: true });
            document.dispatchEvent(event);
            return event.defaultPrevented;
        };
        press('pointerdown');
        expect(select()).toBe(true);
        press('pointerup');
        expect(select()).toBe(false);
    });
});

describe('LibGameDragHandleDirective — keyboard', () => {
    it('each arrow press is a whole drag by step, prevented and kept from the page', () => {
        const { key, events, host } = setup();
        const right = key('ArrowRight');
        key('ArrowUp');
        expect(right.defaultPrevented).toBe(true);
        expect(host.bubbled).toEqual([]);
        expect(events).toEqual([
            'start',
            ['move', { dx: 8, dy: 0 }],
            ['end', true],
            'start',
            ['move', { dx: 0, dy: -8 }],
            ['end', true],
        ]);
    });

    it('Shift moves by largeStep', () => {
        const { key, events } = setup();
        key('ArrowLeft', { shiftKey: true });
        key('ArrowDown', { shiftKey: true });
        expect(events).toEqual([
            'start',
            ['move', { dx: -32, dy: 0 }],
            ['end', true],
            'start',
            ['move', { dx: 0, dy: 32 }],
            ['end', true],
        ]);
    });

    it('leaves shortcuts, other keys and an idle Escape alone', () => {
        const { key, events, host } = setup();
        const ctrl = key('ArrowRight', { ctrlKey: true });
        const escape = key('Escape');
        const enter = key('Enter');
        expect(ctrl.defaultPrevented).toBe(false);
        expect(escape.defaultPrevented).toBe(false);
        expect(enter.defaultPrevented).toBe(false);
        expect(host.bubbled).toEqual(['ArrowRight', 'Escape', 'Enter']);
        expect(events).toEqual([]);
    });
});

describe('LibGameDragHandleDirective — grab mode', () => {
    it('a click grabs; arrows (with Shift) add up; a second click (Enter or Space) drops, committed', () => {
        const { click, key, events, handle, host } = setup();
        click();
        expect(handle.getAttribute('aria-pressed')).toBe('true');
        expect(handle.classList).toContain('lib-game-drag-handle--grabbed');
        expect(document.activeElement).toBe(handle);
        key('ArrowRight');
        key('ArrowDown', { shiftKey: true });
        // The native click drops; the Enter keydown is not prevented, but the game does not see it.
        const enter = key('Enter');
        expect(enter.defaultPrevented).toBe(false);
        click();
        expect(events).toEqual([
            'start',
            ['move', { dx: 8, dy: 0 }],
            ['move', { dx: 8, dy: 32 }],
            ['end', true],
        ]);
        expect(handle.getAttribute('aria-pressed')).toBe('false');
        expect(host.bubbled).toEqual([]);
    });

    it('Escape cancels a grab', () => {
        const { click, key, events, handle } = setup();
        click();
        key('ArrowLeft');
        const escape = key('Escape');
        expect(escape.defaultPrevented).toBe(true);
        expect(events).toEqual(['start', ['move', { dx: -8, dy: 0 }], ['end', false]]);
        expect(handle.getAttribute('aria-pressed')).toBe('false');
    });

    it('a held Enter toggles once', () => {
        const { click, key } = setup();
        click();
        expect(key('Enter', { repeat: true }).defaultPrevented).toBe(true);
    });

    it('the pad nudges by step through an interceptor, so the game does not act; A drops', () => {
        const { click, tap, pad, events, handle } = setup();
        pad.registerAction('game.up', { gamepad: { buttons: [LibGamepadButton.DPAD_UP], stick: ['left-up'] } });
        pad.registerAction('game.confirm', { gamepad: { buttons: [LibGamepadButton.A] } });
        const game: string[] = [];
        const sub = pad.buttonEvents().subscribe(e => game.push(`${e.action}:${e.type}`));

        click();
        tap(LibGamepadButton.DPAD_UP);
        tap(LibGamepadButton.DPAD_RIGHT);
        pad.setVirtualStick(0, 1); // left stick pushed down
        pad.setVirtualStick(0, 0);
        tap(LibGamepadButton.A);
        expect(events).toEqual([
            'start',
            ['move', { dx: 0, dy: -8 }],
            ['move', { dx: 8, dy: -8 }],
            ['move', { dx: 8, dy: 0 }],
            ['end', true],
        ]);
        expect(game).toEqual([]);
        expect(handle.getAttribute('aria-pressed')).toBe('false');

        // Dropped: the pad is the game's again.
        tap(LibGamepadButton.DPAD_UP);
        expect(game).toEqual(['game.up:down', 'game.up:up']);
        expect(events).toHaveLength(5);
        sub.unsubscribe();
    });

    it('B cancels', () => {
        const { click, tap, events } = setup();
        click();
        tap(LibGamepadButton.DPAD_LEFT);
        tap(LibGamepadButton.B);
        expect(events).toEqual(['start', ['move', { dx: -8, dy: 0 }], ['end', false]]);
    });

    it('a held direction repeats until it is let go', () => {
        vi.useFakeTimers();
        const { click, pad, events, refresh } = setup();
        click();
        pad.setVirtualButton(LibGamepadButton.DPAD_DOWN, true);
        expect(events).toEqual(['start', ['move', { dx: 0, dy: 8 }]]);
        vi.advanceTimersByTime(250); // repeatDelayMs
        expect(events.at(-1)).toEqual(['move', { dx: 0, dy: 16 }]);
        vi.advanceTimersByTime(250 * 2); // repeatIntervalMs, twice
        expect(events.at(-1)).toEqual(['move', { dx: 0, dy: 32 }]);
        pad.setVirtualButton(LibGamepadButton.DPAD_DOWN, false);
        vi.advanceTimersByTime(1000);
        refresh();
        expect(events).toHaveLength(5);
    });

    it('passes other pad buttons through to the game', () => {
        const { click, tap, pad } = setup();
        pad.registerAction('game.menu', { gamepad: { buttons: [LibGamepadButton.START] } });
        const game: string[] = [];
        const sub = pad.buttonEvents().subscribe(e => game.push(`${e.action}:${e.type}`));
        click();
        tap(LibGamepadButton.START);
        expect(game).toEqual(['game.menu:down', 'game.menu:up']);
        sub.unsubscribe();
    });

    it('focus leaving the handle cancels the grab', () => {
        const { click, key, root, events, refresh } = setup();
        click();
        key('ArrowRight');
        root.querySelector<HTMLButtonElement>('#elsewhere')!.focus();
        refresh();
        expect(events).toEqual(['start', ['move', { dx: 8, dy: 0 }], ['end', false]]);
    });

    it('a pointer drag inside a grab continues from the nudged offset, and its release drops', () => {
        const { click, key, press, events } = setup();
        click();
        key('ArrowRight');
        press('pointerdown', { x: 0, y: 0 });
        press('pointermove', { x: 10, y: 10 });
        press('pointerup', { x: 10, y: 10 });
        click();
        expect(events).toEqual(['start', ['move', { dx: 8, dy: 0 }], ['move', { dx: 18, dy: 10 }], ['end', true]]);
    });
});

describe('LibGameDragHandleDirective — disabled', () => {
    it('is aria-disabled and ignores pointer, keys, clicks and the pad', () => {
        const { handle, press, key, click, tap, events } = setup(h => h.disabled.set(true));
        expect(handle.getAttribute('aria-disabled')).toBe('true');
        press('pointerdown');
        press('pointermove', { x: 50 });
        press('pointerup', { x: 50 });
        const arrow = key('ArrowRight');
        click();
        tap(LibGamepadButton.DPAD_UP);
        expect(events).toEqual([]);
        expect(arrow.defaultPrevented).toBe(false);
        expect(handle.getAttribute('aria-pressed')).toBe('false');
    });

    it('disabling mid-drag cancels the pointer drag', () => {
        const { press, click, host, refresh, events } = setup();
        press('pointerdown');
        press('pointermove', { x: 20 });
        host.disabled.set(true);
        refresh();
        press('pointermove', { x: 30 });
        press('pointerup', { x: 30 });
        click();
        expect(events).toEqual(['start', ['move', { dx: 20, dy: 0 }], ['end', false]]);
    });

    it('disabling mid-grab cancels it and hands the pad back', () => {
        const { click, tap, pad, host, refresh, events } = setup();
        pad.registerAction('game.up', { gamepad: { buttons: [LibGamepadButton.DPAD_UP] } });
        const game: string[] = [];
        const sub = pad.buttonEvents().subscribe(e => game.push(`${e.action}:${e.type}`));
        click();
        tap(LibGamepadButton.DPAD_UP);
        host.disabled.set(true);
        refresh();
        tap(LibGamepadButton.DPAD_UP);
        expect(events).toEqual(['start', ['move', { dx: 0, dy: -8 }], ['end', false]]);
        expect(game).toEqual(['game.up:down', 'game.up:up']);
        sub.unsubscribe();
    });
});
