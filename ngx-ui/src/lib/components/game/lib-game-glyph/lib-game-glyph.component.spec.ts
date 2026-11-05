import { Component, signal } from '@angular/core';
import type { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { TranslateLoader, TranslateModule, TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LibGamepadService } from '../../../services/gamepad/lib-gamepad.service';
import { LibGamepadButton } from '../../../services/gamepad/lib-gamepad.types';
import { LibGameGlyphComponent } from './lib-game-glyph.component';
import { libGameGlyphForButton, libGameGlyphForKey } from './lib-game-glyph.tables';

const XBOX = 'Xbox 360 Controller (XInput STANDARD GAMEPAD)';
const DUALSENSE = 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)';
const SWITCH_PRO = '57e-2009-Pro Controller';
const UNKNOWN = 'USB Gamepad (STANDARD GAMEPAD Vendor: 0079 Product: 0011)';

/** A synthetic W3C standard-mapping `Gamepad` (jsdom has no Gamepad API). */
function pad(id: string, pressed: number[] = []): Gamepad {
    const buttons = Array.from({ length: 17 }, (_, i) => {
        const down = pressed.includes(i);
        return { pressed: down, touched: down, value: down ? 1 : 0 };
    });
    return { id, index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons } as unknown as Gamepad;
}

let pads: Gamepad[] = [];
const originals = {
    getGamepads: Object.getOwnPropertyDescriptor(navigator, 'getGamepads'),
    requestAnimationFrame: Object.getOwnPropertyDescriptor(window, 'requestAnimationFrame'),
    cancelAnimationFrame: Object.getOwnPropertyDescriptor(window, 'cancelAnimationFrame'),
};

function restore(target: object, key: string, descriptor: PropertyDescriptor | undefined): void {
    if (descriptor) Object.defineProperty(target, key, descriptor);
    else Reflect.deleteProperty(target, key);
}

/** The browser reports `next` and the service reads it: a pad press makes the pad the last device. */
function padFrame(next: Gamepad[]): void {
    pads = next;
    window.dispatchEvent(new Event('gamepadconnected'));
}

/** Press a pad button on a pad of this make, and let go (so the next press is fresh). */
function pressPad(id: string, button: number = LibGamepadButton.A): void {
    padFrame([pad(id, [button])]);
    padFrame([pad(id)]);
}

function pressKey(key: string): void {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key, code: `Key${key}`, bubbles: true }));
    document.body.dispatchEvent(new KeyboardEvent('keyup', { key, code: `Key${key}`, bubbles: true }));
}

@Component({
    imports: [LibGameGlyphComponent],
    template: `
        <lib-game-glyph
            [action]="action()"
            [button]="button()"
            [ariaLabel]="ariaLabel()"
            [decorative]="decorative()"
        />
    `,
})
class HostComponent {
    readonly action = signal<string | null>('confirm');
    readonly button = signal<number | null>(null);
    readonly ariaLabel = signal('');
    readonly decorative = signal(false);
}

class FakeLoader {
    getTranslation() {
        return of({
            lib_game_glyph: {
                button_a: 'Botón A',
                cross: 'Botón equis',
                key_enter: 'Tecla Intro',
                key: 'Tecla {{key}}',
            },
        });
    }
}

function setup({ translated = false } = {}) {
    TestBed.configureTestingModule({
        imports: [
            HostComponent,
            ...(translated ? [TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } })] : []),
        ],
    });
    if (translated) TestBed.inject(TranslateService).use('es');
    const gamepad = TestBed.inject(LibGamepadService);
    gamepad.registerAction('confirm', { keyboard: ['Enter', ' '], gamepad: { buttons: [LibGamepadButton.A] } });
    const fixture: ComponentFixture<HostComponent> = TestBed.createComponent(HostComponent);
    const el = () => fixture.nativeElement.querySelector('lib-game-glyph') as HTMLElement;
    const render = () => {
        fixture.detectChanges();
        return el();
    };
    render();
    return { fixture, gamepad, el, render, host: fixture.componentInstance };
}

beforeEach(() => {
    pads = [];
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => pads });
    // Frames are driven by `padFrame`; the loop itself never runs.
    Object.defineProperty(window, 'requestAnimationFrame', { configurable: true, value: () => 1 });
    Object.defineProperty(window, 'cancelAnimationFrame', { configurable: true, value: () => undefined });
});

afterEach(() => {
    TestBed.resetTestingModule();
    restore(navigator, 'getGamepads', originals.getGamepads);
    restore(window, 'requestAnimationFrame', originals.requestAnimationFrame);
    restore(window, 'cancelAnimationFrame', originals.cancelAnimationFrame);
});

describe('LibGameGlyphComponent — device and family', () => {
    it('shows the first bound key while the keyboard was last used', () => {
        const { el } = setup();
        expect(el().textContent.trim()).toBe('Enter');
        expect(el().dataset['kind']).toBe('key');
        expect(el().hasAttribute('data-family')).toBe(false);
    });

    it("switches to the pad's own glyph on a pad press, per family, and back on a key press", () => {
        const { render } = setup();

        pressPad(XBOX);
        expect(render().textContent.trim()).toBe('A');
        expect(render().dataset['family']).toBe('xbox');
        expect(render().dataset['kind']).toBe('face');

        pressPad(DUALSENSE);
        expect(render().textContent.trim()).toBe('✕');
        expect(render().dataset['family']).toBe('playstation');

        // Index 0 is the bottom face button: a Nintendo pad prints B there.
        pressPad(SWITCH_PRO);
        expect(render().textContent.trim()).toBe('B');
        expect(render().dataset['family']).toBe('nintendo');

        pressPad(UNKNOWN);
        expect(render().dataset['family']).toBe('generic');
        expect(render().textContent.trim()).toBe('');
        const on = render().querySelector('.lib-game-glyph__dot--on') as HTMLElement;
        expect(on.dataset['position']).toBe('south');
        expect(render().querySelectorAll('.lib-game-glyph__dot')).toHaveLength(4);

        pressKey('x');
        expect(render().textContent.trim()).toBe('Enter');
    });

    it('follows a remap without being told', () => {
        const { gamepad, render } = setup();
        gamepad.registerAction('confirm', { keyboard: ['z'], gamepad: { buttons: [LibGamepadButton.RB] } });
        expect(render().textContent.trim()).toBe('Z');

        pressPad(DUALSENSE, LibGamepadButton.Y);
        expect(render().textContent.trim()).toBe('R1');
        expect(render().dataset['kind']).toBe('shoulder');
    });

    it('draws a `button` as a pad glyph in the current family, whatever the last device', () => {
        const { host, render } = setup();
        host.button.set(LibGamepadButton.START);
        expect(render().textContent.trim()).toBe('Start');

        pressPad(XBOX);
        expect(render().textContent.trim()).toBe('Menu');
        host.button.set(LibGamepadButton.DPAD_LEFT);
        expect(render().textContent.trim()).toBe('←');
        expect(render().dataset['kind']).toBe('dpad');
    });
});

describe('LibGameGlyphComponent — nothing bound renders nothing', () => {
    it('an unregistered action', () => {
        const { host, render } = setup();
        host.action.set('jump');
        const el = render();
        expect(el.hidden).toBe(true);
        expect(el.textContent.trim()).toBe('');
        expect(el.hasAttribute('role')).toBe(false);
        expect(el.hasAttribute('aria-label')).toBe(false);
    });

    it('an action with no binding for the current device', () => {
        const { gamepad, host, render } = setup();
        gamepad.registerAction('menu', { keyboard: ['Escape'] });
        host.action.set('menu');
        expect(render().textContent.trim()).toBe('Esc');

        pressPad(XBOX);
        expect(render().hidden).toBe(true);
        expect(render().textContent.trim()).toBe('');
    });

    it('no action and no button', () => {
        const { host, render } = setup();
        host.action.set(null);
        expect(render().hidden).toBe(true);
    });
});

describe('LibGameGlyphComponent — accessible name', () => {
    it('is a named img with the built-in English name when nothing translates it', () => {
        const { render } = setup();
        expect(render().getAttribute('role')).toBe('img');
        expect(render().getAttribute('aria-label')).toBe('Enter key');
        expect(render().hasAttribute('aria-hidden')).toBe(false);

        pressPad(DUALSENSE);
        expect(render().getAttribute('aria-label')).toBe('Cross button');
        pressPad(UNKNOWN);
        expect(render().getAttribute('aria-label')).toBe('Bottom face button');
    });

    it("uses the app's translation when it has the key, and English when it does not", async () => {
        const { fixture, render } = setup({ translated: true });
        await fixture.whenStable();
        expect(render().getAttribute('aria-label')).toBe('Tecla Intro');

        pressPad(XBOX);
        expect(render().getAttribute('aria-label')).toBe('Botón A');
        pressPad(DUALSENSE);
        expect(render().getAttribute('aria-label')).toBe('Botón equis');
        // No `nintendo`-specific key in this app's file, and no `button_b`.
        pressPad(SWITCH_PRO);
        expect(render().getAttribute('aria-label')).toBe('B button');
    });

    it('fills a parameterised key name', async () => {
        const { fixture, gamepad, render } = setup({ translated: true });
        gamepad.registerAction('confirm', { keyboard: ['q'] });
        await fixture.whenStable();
        expect(render().getAttribute('aria-label')).toBe('Tecla Q');
    });

    it('prefers `ariaLabel`', () => {
        const { host, render } = setup();
        host.ariaLabel.set('Confirm');
        expect(render().getAttribute('aria-label')).toBe('Confirm');
    });

    it('is hidden from assistive tech when decorative', () => {
        const { host, render } = setup();
        host.decorative.set(true);
        host.ariaLabel.set('Confirm');
        const el = render();
        expect(el.getAttribute('aria-hidden')).toBe('true');
        expect(el.hasAttribute('role')).toBe(false);
        expect(el.hasAttribute('aria-label')).toBe(false);
        expect(el.textContent.trim()).toBe('Enter');
    });
});

describe('libGameGlyphForButton / libGameGlyphForKey', () => {
    it('names every standard button in every family', () => {
        for (const family of ['xbox', 'playstation', 'nintendo', 'generic'] as const) {
            for (let button = 0; button <= LibGamepadButton.META; button++) {
                const glyph = libGameGlyphForButton(button, family);
                expect(glyph.name, `${family} ${button}`).not.toMatch(/^Button \d/);
                expect(glyph.nameKey).toMatch(/^lib_game_glyph\.[a-z0-9_]+$/);
            }
        }
    });

    it('numbers a button past the standard mapping', () => {
        expect(libGameGlyphForButton(17, 'xbox')).toMatchObject({ label: '#18', name: 'Button 18', nameParams: { number: '18' } });
    });

    it('labels named keys, and upper-cases the rest', () => {
        expect(libGameGlyphForKey('escape')).toMatchObject({ label: 'Esc', name: 'Escape key' });
        expect(libGameGlyphForKey('arrowup')).toMatchObject({ label: '↑', name: 'Up arrow key' });
        expect(libGameGlyphForKey(' ')).toMatchObject({ label: 'Space', name: 'Space key' });
        expect(libGameGlyphForKey('w')).toMatchObject({ label: 'W', name: 'W key', nameParams: { key: 'W' } });
        expect(libGameGlyphForKey('f2')).toMatchObject({ label: 'F2', name: 'F2 key' });
    });
});
