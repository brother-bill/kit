import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Dir } from '@angular/cdk/bidi';
import { OverlayContainer } from '@angular/cdk/overlay';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LibGameScrollStripComponent } from '../lib-game-scroll-strip/lib-game-scroll-strip.component';
import { LibGamepadService } from '../../../services/gamepad/lib-gamepad.service';
import { LibGamepadButton } from '../../../services/gamepad/lib-gamepad.types';
import { LibGameActionBarItemDirective } from './lib-game-action-bar-item.directive';
import { LibGameActionBarComponent } from './lib-game-action-bar.component';
import { type LibGameActionBarPoint, isLibGameActionBarRect, libGameActionBarPlacement } from './lib-game-action-bar.placement';

@Component({
    standalone: true,
    imports: [LibGameActionBarComponent, LibGameActionBarItemDirective, Dir],
    template: `
        <div [dir]="dir()">
            <lib-game-action-bar
                ariaLabel="Piece"
                [gamepad]="gamepad()"
                [anchor]="anchor()"
                (dismiss)="dismissed = dismissed + 1">
                <button libGameActionBarItem label="Rotate" (click)="pressed.push('rotate')">
                    <img alt="" src="data:image/png;base64," />
                </button>
                <button libGameActionBarItem label="Lock" [pressed]="locked()" (click)="pressed.push('lock')">
                    <img alt="" src="data:image/png;base64," />
                </button>
                <button libGameActionBarItem label="Paint" disabled (click)="pressed.push('paint')">
                    <img alt="" src="data:image/png;base64," />
                </button>
                <button libGameActionBarItem label="Remove" (click)="pressed.push('remove')">
                    <img alt="" src="data:image/png;base64," />
                </button>
            </lib-game-action-bar>
        </div>
    `,
})
class HostComponent {
    readonly dir = signal<'ltr' | 'rtl'>('ltr');
    readonly gamepad = signal(false);
    readonly locked = signal(true);
    readonly anchor = signal<LibGameActionBarPoint | null>(null);
    dismissed = 0;
    readonly pressed: string[] = [];
}

describe('LibGameActionBarComponent', () => {
    let fixture: ComponentFixture<HostComponent>;
    let host: HostComponent;
    let root: HTMLElement;
    let bar: LibGameActionBarComponent;

    const barEl = () => root.querySelector('lib-game-action-bar') as HTMLElement;
    const items = () => Array.from(root.querySelectorAll<HTMLButtonElement>('[libGameActionBarItem]'));
    const item = (label: string) => items().find(b => b.getAttribute('aria-label') === label)!;
    const key = (target: Element, k: string) =>
        target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

    async function settle(): Promise<void> {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    beforeEach(async () => {
        fixture = TestBed.createComponent(HostComponent);
        host = fixture.componentInstance;
        root = fixture.nativeElement as HTMLElement;
        document.body.appendChild(root);
        await settle();
        bar = fixture.debugElement.query(d => d.name === 'lib-game-action-bar').componentInstance as LibGameActionBarComponent;
    });

    afterEach(() => {
        root.remove();
        TestBed.inject(OverlayContainer).ngOnDestroy();
    });

    describe('toolbar and items', () => {
        it('is a named toolbar whose items sit in a scroll strip', () => {
            expect(barEl().getAttribute('role')).toBe('toolbar');
            expect(barEl().getAttribute('aria-label')).toBe('Piece');
            const track = barEl().querySelector('lib-game-scroll-strip .lib-game-scroll-strip__track')!;
            expect(track.querySelectorAll('[libGameActionBarItem]').length).toBe(4);
        });

        it('makes every item a secondary game button', () => {
            for (const button of items()) {
                expect(button.classList).toContain('lib-game-btn');
                expect(button.classList).toContain('lib-game-action-bar__item');
                expect(button.getAttribute('data-variant')).toBe('secondary');
                expect(button.getAttribute('type')).toBe('button');
            }
        });

        it('uses the label as the accessible name and the tooltip, without a duplicate description', async () => {
            const rotate = item('Rotate');
            expect(rotate.getAttribute('aria-describedby')).toBeNull();
            rotate.dispatchEvent(new Event('mouseenter'));
            await settle();
            const bubble = document.querySelector('.cdk-overlay-container');
            expect(bubble?.textContent).toContain('Rotate');
        });

        it('marks a toggle with aria-pressed and leaves a plain action without it', async () => {
            expect(item('Lock').getAttribute('aria-pressed')).toBe('true');
            expect(item('Rotate').hasAttribute('aria-pressed')).toBe(false);
            host.locked.set(false);
            await settle();
            expect(item('Lock').getAttribute('aria-pressed')).toBe('false');
        });
    });

    describe('roving focus', () => {
        it('keeps one Tab stop, on the first item', () => {
            // The disabled one is left alone: it cannot take focus anyway.
            expect(items().filter(b => !b.disabled).map(b => b.tabIndex)).toEqual([0, -1, -1]);
            expect(bar.activeIndex()).toBe(0);
        });

        it('walks with the arrows, skipping the disabled item, wrapping, with Home and End', () => {
            item('Rotate').focus();
            key(item('Rotate'), 'ArrowRight');
            expect(document.activeElement).toBe(item('Lock'));
            key(item('Lock'), 'ArrowRight');
            expect(document.activeElement).toBe(item('Remove'));
            key(item('Remove'), 'ArrowRight');
            expect(document.activeElement).toBe(item('Rotate'));
            key(item('Rotate'), 'End');
            expect(document.activeElement).toBe(item('Remove'));
            key(item('Remove'), 'Home');
            expect(document.activeElement).toBe(item('Rotate'));
            expect(bar.activeIndex()).toBe(0);
        });

        it('reverses the arrows right to left', async () => {
            host.dir.set('rtl');
            await settle();
            item('Rotate').focus();
            key(item('Rotate'), 'ArrowLeft');
            expect(document.activeElement).toBe(item('Lock'));
            key(item('Lock'), 'ArrowRight');
            expect(document.activeElement).toBe(item('Rotate'));
        });
    });

    describe('host API', () => {
        it('focuses the first item, an item by index, and refuses a disabled or missing one', () => {
            expect(bar.focusFirst()).toBe(true);
            expect(document.activeElement).toBe(item('Rotate'));
            expect(bar.focusItem(3)).toBe(true);
            expect(document.activeElement).toBe(item('Remove'));
            expect(bar.activeIndex()).toBe(3);
            expect(item('Remove').tabIndex).toBe(0);
            expect(bar.focusItem(2)).toBe(false);
            expect(bar.focusItem(9)).toBe(false);
            expect(bar.activeIndex()).toBe(3);
        });

        it('steps over enabled items, wrapping both ways', () => {
            bar.focusFirst();
            bar.step(1);
            expect(bar.activeIndex()).toBe(1);
            bar.step(1);
            expect(bar.activeIndex()).toBe(3);
            bar.step(1);
            expect(bar.activeIndex()).toBe(0);
            bar.step(-1);
            expect(bar.activeIndex()).toBe(3);
            expect(document.activeElement).toBe(item('Remove'));
        });

        it('tracks focus that arrives from outside its API', () => {
            item('Lock').focus();
            expect(bar.activeIndex()).toBe(1);
        });

        it('activates the active item with a native click', () => {
            bar.focusItem(1);
            expect(bar.activateFocused()).toBe(true);
            expect(host.pressed).toEqual(['lock']);
        });

        it('emits dismiss on Escape, but not with a modifier', () => {
            item('Rotate').focus();
            key(item('Rotate'), 'Escape');
            expect(host.dismissed).toBe(1);
            item('Rotate').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', shiftKey: true, bubbles: true }));
            expect(host.dismissed).toBe(1);
        });
    });

    describe('gamepad', () => {
        const press = (pad: LibGamepadService, button: number) => {
            pad.setVirtualButton(button, true);
            pad.setVirtualButton(button, false);
        };

        it('ignores the pad while its gamepad input is off (the default)', () => {
            const pad = TestBed.inject(LibGamepadService);
            bar.focusFirst();
            press(pad, LibGamepadButton.DPAD_RIGHT);
            press(pad, LibGamepadButton.A);
            press(pad, LibGamepadButton.B);
            expect(bar.activeIndex()).toBe(0);
            expect(host.pressed).toEqual([]);
            expect(host.dismissed).toBe(0);
        });

        it('steps with the d-pad, presses with A and dismisses with B once on', async () => {
            const pad = TestBed.inject(LibGamepadService);
            host.gamepad.set(true);
            await settle();
            bar.focusFirst();
            press(pad, LibGamepadButton.DPAD_RIGHT);
            expect(bar.activeIndex()).toBe(1);
            press(pad, LibGamepadButton.DPAD_RIGHT);
            expect(bar.activeIndex()).toBe(3);
            press(pad, LibGamepadButton.DPAD_LEFT);
            expect(bar.activeIndex()).toBe(1);
            press(pad, LibGamepadButton.A);
            expect(host.pressed).toEqual(['lock']);
            press(pad, LibGamepadButton.B);
            expect(host.dismissed).toBe(1);
        });

        it('steps the d-pad by what is visually there in RTL', async () => {
            const pad = TestBed.inject(LibGamepadService);
            host.dir.set('rtl');
            host.gamepad.set(true);
            await settle();
            bar.focusFirst();
            press(pad, LibGamepadButton.DPAD_LEFT);
            expect(bar.activeIndex()).toBe(1);
        });

        it('stops listening when it is turned off again', async () => {
            const pad = TestBed.inject(LibGamepadService);
            host.gamepad.set(true);
            await settle();
            host.gamepad.set(false);
            await settle();
            bar.focusFirst();
            press(pad, LibGamepadButton.DPAD_RIGHT);
            expect(bar.activeIndex()).toBe(0);
        });
    });

    describe('overflow', () => {
        /** jsdom lays nothing out: state the strip's geometry, as its own spec does. */
        function layout(strip: number, track: number): void {
            const set = (node: Element, prop: string, value: number) =>
                Object.defineProperty(node, prop, { configurable: true, value });
            const stripEl = barEl().querySelector('lib-game-scroll-strip')!;
            const viewport = stripEl.querySelector('.lib-game-scroll-strip__viewport')!;
            set(stripEl, 'clientWidth', strip);
            set(stripEl.querySelector('.lib-game-scroll-strip__track')!, 'offsetWidth', track);
            set(viewport, 'clientWidth', Math.min(strip, track));
            set(viewport, 'scrollWidth', track);
            viewport.dispatchEvent(new Event('scroll'));
            fixture.detectChanges();
        }
        const arrows = () =>
            Array.from(barEl().querySelectorAll<HTMLButtonElement>('.lib-game-scroll-strip__arrow'));

        it('shows no page arrows when the items fit', () => {
            layout(400, 200);
            expect(arrows().every(a => a.hidden)).toBe(true);
        });

        it('hands focus moves to the strip, which scrolls the item into view', () => {
            const reveal = vi.spyOn(LibGameScrollStripComponent.prototype, 'reveal');
            bar.focusItem(3);
            expect(reveal).toHaveBeenCalledWith(expect.objectContaining({ target: item('Remove') }));
            reveal.mockRestore();
        });

        it('shows the page arrows, out of the tab order, when they do not', () => {
            layout(100, 200);
            expect(arrows().every(a => !a.hidden)).toBe(true);
            expect(arrows().every(a => a.tabIndex === -1 && a.getAttribute('aria-hidden') === 'true')).toBe(true);
        });
    });

    describe('anchor', () => {
        it('stays in flow without one', () => {
            expect(barEl().classList).not.toContain('lib-game-action-bar--anchored');
            expect(barEl().style.top).toBe('');
            expect(barEl().style.visibility).toBe('');
        });

        it('places itself above the anchor inside its offset parent, flipping below when it must', async () => {
            const parent = barEl().parentElement!;
            const set = (node: Element, prop: string, value: unknown) =>
                Object.defineProperty(node, prop, { configurable: true, value });
            set(barEl(), 'offsetParent', parent);
            set(barEl(), 'offsetWidth', 100);
            set(barEl(), 'offsetHeight', 50);
            set(parent, 'clientWidth', 400);
            set(parent, 'clientHeight', 300);

            host.anchor.set({ x: 200, y: 150 });
            await settle();
            expect(barEl().classList).toContain('lib-game-action-bar--anchored');
            expect(barEl().style.left).toBe('150px');
            expect(barEl().style.top).toBe('92px');
            expect(barEl().dataset['side']).toBe('above');

            host.anchor.set({ x: 10, y: 20 });
            await settle();
            expect(barEl().style.left).toBe('0px');
            expect(barEl().style.top).toBe('28px');
            expect(barEl().dataset['side']).toBe('below');
            expect(barEl().style.visibility).toBe('');
        });
    });
});

describe('libGameActionBarPlacement', () => {
    const bounds = { left: 0, top: 0, width: 400, height: 300 };
    const bar = { width: 100, height: 50 };

    it('centres the bar above the anchor, a gap clear of it', () => {
        expect(libGameActionBarPlacement({ x: 200, y: 150 }, bar, bounds, 8)).toEqual({
            left: 150,
            top: 92,
            side: 'above',
        });
    });

    it('flips below when there is no room above', () => {
        expect(libGameActionBarPlacement({ x: 200, y: 40 }, bar, bounds, 8)).toEqual({
            left: 150,
            top: 48,
            side: 'below',
        });
    });

    it('clamps sideways at either edge', () => {
        expect(libGameActionBarPlacement({ x: 10, y: 150 }, bar, bounds).left).toBe(0);
        expect(libGameActionBarPlacement({ x: 395, y: 150 }, bar, bounds).left).toBe(300);
    });

    it('clamps inside the bounds when it fits on neither side', () => {
        const tall = { width: 100, height: 200 };
        expect(libGameActionBarPlacement({ x: 200, y: 150 }, tall, bounds, 8)).toEqual({
            left: 150,
            top: 0,
            side: 'above',
        });
    });

    it('respects offset bounds', () => {
        const offset = { left: 50, top: 100, width: 300, height: 200 };
        expect(libGameActionBarPlacement({ x: 60, y: 120 }, bar, offset, 8)).toEqual({
            left: 50,
            top: 128,
            side: 'below',
        });
    });

    it('pins a bar wider than the bounds to their start edge', () => {
        expect(libGameActionBarPlacement({ x: 200, y: 150 }, { width: 500, height: 50 }, bounds).left).toBe(0);
    });

    describe('a box anchor', () => {
        // A piece 40 px wide standing from y 100 (its top) to y 180 (its base).
        const piece = { left: 230, top: 100, right: 270, bottom: 180 };

        it('centres on the box and stands a gap above its top', () => {
            expect(libGameActionBarPlacement(piece, bar, bounds, 8)).toEqual({
                left: 200,
                top: 42,
                side: 'above',
            });
        });

        it('flips below its BOTTOM, never over the box itself', () => {
            const high = { left: 230, top: 30, right: 270, bottom: 110 };
            expect(libGameActionBarPlacement(high, bar, bounds, 8)).toEqual({
                left: 200,
                top: 118,
                side: 'below',
            });
        });

        it('clamps a box at the edge sideways, as a point', () => {
            const edge = { left: 380, top: 100, right: 420, bottom: 180 };
            expect(libGameActionBarPlacement(edge, bar, bounds, 8).left).toBe(300);
        });

        it('is the point anchor when the box has no size', () => {
            const point = { x: 200, y: 150 };
            expect(libGameActionBarPlacement({ left: 200, top: 150, right: 200, bottom: 150 }, bar, bounds, 8)).toEqual(
                libGameActionBarPlacement(point, bar, bounds, 8),
            );
        });

        it('tells a box from a point', () => {
            expect(isLibGameActionBarRect(piece)).toBe(true);
            expect(isLibGameActionBarRect({ x: 1, y: 2 })).toBe(false);
        });
    });
});
