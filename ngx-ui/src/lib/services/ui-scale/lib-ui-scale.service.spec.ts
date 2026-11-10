import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { DOCUMENT, isSignal } from '@angular/core';
import {
    LIB_UI_SCALE_CSS_PROPERTY,
    LIB_UI_SCALE_STORAGE_KEY,
    LibUiScaleService,
    provideUiScale,
} from './lib-ui-scale.service';
import { LIB_STORAGE, LibMemoryStorage, safeLocalStorage } from '../../storage/lib-storage';

/**
 * jsdom has no layout, so `innerWidth` is whatever it is told. The real
 * `requestAnimationFrame` here is the timer-backed shim from test-setup.ts,
 * so a resize settles after one macrotask.
 */
function setViewportWidth(width: number): void {
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
}

const nextFrame = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 5));

describe('LibUiScaleService', () => {
    const root = document.documentElement;

    beforeEach(() => {
        setViewportWidth(1280);
        localStorage.clear();
    });

    afterEach(() => {
        root.style.removeProperty(LIB_UI_SCALE_CSS_PROPERTY);
        localStorage.clear();
    });

    describe('with provideUiScale()', () => {
        it('is preference × fluid default, and writes the product to <html>', () => {
            setViewportWidth(1920);
            TestBed.configureTestingModule({
                providers: [provideUiScale({ storage: LibMemoryStorage })],
            });
            const svc = TestBed.inject(LibUiScaleService);
            TestBed.tick();

            expect(svc.enabled).toBe(true);
            expect(svc.viewportWidth()).toBe(1920);
            expect(svc.fluidDefault()).toBeCloseTo(1.1, 6);
            expect(svc.effective()).toBeCloseTo(1.1, 6);
            expect(root.style.getPropertyValue(LIB_UI_SCALE_CSS_PROPERTY)).toBe('1.1');

            svc.preference.set(1.25);
            TestBed.tick();

            expect(svc.effective()).toBeCloseTo(1.375, 6);
            expect(svc.rootFontPx()).toBeCloseTo(svc.defaultFontPx * 1.375, 6);
            expect(root.style.getPropertyValue(LIB_UI_SCALE_CSS_PROPERTY)).toBe('1.375');
        });

        it('exposes preference as a writable signal that clamps on every write', () => {
            TestBed.configureTestingModule({
                providers: [provideUiScale({ storage: LibMemoryStorage })],
            });
            const svc = TestBed.inject(LibUiScaleService);

            expect(isSignal(svc.preference)).toBe(true);

            svc.preference.set(3);
            expect(svc.preference()).toBe(1.5);

            svc.preference.update(current => current - 2);
            expect(svc.preference()).toBe(0.875);

            svc.preference.set(Number.NaN);
            expect(svc.preference()).toBe(1);
        });

        it('persists the clamped preference and reads it back on the next start', () => {
            const storage = new LibMemoryStorage();
            TestBed.configureTestingModule({ providers: [provideUiScale({ storage })] });
            TestBed.inject(LibUiScaleService).preference.set(1.2);

            expect(storage.getItem(LIB_UI_SCALE_STORAGE_KEY)).toBe('1.2');

            TestBed.resetTestingModule();
            TestBed.configureTestingModule({ providers: [provideUiScale({ storage })] });
            const restarted = TestBed.inject(LibUiScaleService);

            expect(restarted.preference()).toBe(1.2);
            expect(restarted.effective()).toBeCloseTo(1.2, 6);
        });

        it('stores the clamped value, so an out-of-range write cannot poison the next start', () => {
            const storage = new LibMemoryStorage();
            TestBed.configureTestingModule({ providers: [provideUiScale({ storage })] });
            TestBed.inject(LibUiScaleService).preference.set(9);

            expect(storage.getItem(LIB_UI_SCALE_STORAGE_KEY)).toBe('1.5');
        });

        it.each(['garbage', '', 'NaN', '{"scale":2}', 'Infinity'])(
            'reads corrupt storage (%j) as 1',
            raw => {
                const storage = new LibMemoryStorage();
                storage.setItem(LIB_UI_SCALE_STORAGE_KEY, raw);
                TestBed.configureTestingModule({ providers: [provideUiScale({ storage })] });
                const svc = TestBed.inject(LibUiScaleService);

                expect(svc.preference()).toBe(1);
                expect(svc.effective()).toBe(1);
            },
        );

        it('uses localStorage under the configured key when no storage is injected', () => {
            TestBed.configureTestingModule({ providers: [provideUiScale({ storageKey: 'spec-scale' })] });
            TestBed.inject(LibUiScaleService).preference.set(1.125);

            expect(localStorage.getItem('spec-scale')).toBe('1.125');
            expect(localStorage.getItem(LIB_UI_SCALE_STORAGE_KEY)).toBeNull();
        });

        it('persists through LIB_STORAGE when no storage option is given', () => {
            const shared = new LibMemoryStorage();
            shared.setItem(LIB_UI_SCALE_STORAGE_KEY, '1.25');
            TestBed.configureTestingModule({
                providers: [{ provide: LIB_STORAGE, useValue: shared }, provideUiScale()],
            });
            const svc = TestBed.inject(LibUiScaleService);
            expect(svc.preference()).toBe(1.25);

            svc.preference.set(1.125);
            expect(shared.getItem(LIB_UI_SCALE_STORAGE_KEY)).toBe('1.125');
            expect(localStorage.getItem(LIB_UI_SCALE_STORAGE_KEY)).toBeNull();
        });

        it('prefers its own storage option over LIB_STORAGE', () => {
            const shared = new LibMemoryStorage();
            const own = new LibMemoryStorage();
            TestBed.configureTestingModule({
                providers: [
                    { provide: LIB_STORAGE, useValue: shared },
                    provideUiScale({ storage: own }),
                ],
            });
            TestBed.inject(LibUiScaleService).preference.set(1.125);

            expect(own.getItem(LIB_UI_SCALE_STORAGE_KEY)).toBe('1.125');
            expect(shared.getItem(LIB_UI_SCALE_STORAGE_KEY)).toBeNull();
        });

        it('works for the session when reading localStorage throws', () => {
            const blocked = Object.defineProperty({}, 'localStorage', {
                get() {
                    throw new DOMException('The operation is insecure.', 'SecurityError');
                },
            }) as Window;
            TestBed.configureTestingModule({
                providers: [
                    { provide: LIB_STORAGE, useValue: safeLocalStorage(blocked) },
                    provideUiScale(),
                ],
            });
            const svc = TestBed.inject(LibUiScaleService);

            expect(svc.preference()).toBe(1);
            svc.preference.set(1.25);
            expect(svc.preference()).toBe(1.25);
        });

        it('tracks the viewport width on resize, at most once per frame', async () => {
            TestBed.configureTestingModule({
                providers: [provideUiScale({ storage: LibMemoryStorage })],
            });
            const svc = TestBed.inject(LibUiScaleService);
            const raf = vi.spyOn(window, 'requestAnimationFrame');

            setViewportWidth(2560);
            window.dispatchEvent(new Event('resize'));
            window.dispatchEvent(new Event('resize'));
            window.dispatchEvent(new Event('resize'));

            expect(raf).toHaveBeenCalledTimes(1);
            expect(svc.viewportWidth()).toBe(1280);

            await nextFrame();

            expect(svc.viewportWidth()).toBe(2560);
            expect(svc.fluidDefault()).toBeCloseTo(1.18, 6);
            raf.mockRestore();
        });

        it('exposes devicePixelRatio without multiplying it in', () => {
            Object.defineProperty(window, 'devicePixelRatio', {
                configurable: true,
                writable: true,
                value: 2,
            });
            setViewportWidth(1920);
            TestBed.configureTestingModule({
                providers: [provideUiScale({ storage: LibMemoryStorage })],
            });
            const svc = TestBed.inject(LibUiScaleService);

            expect(svc.devicePixelRatio()).toBe(2);
            expect(svc.effective()).toBeCloseTo(1.1, 6);
            Object.defineProperty(window, 'devicePixelRatio', {
                configurable: true,
                writable: true,
                value: 1,
            });
        });

        it('writes nothing to <html> with applyToDocument: false', () => {
            setViewportWidth(1920);
            TestBed.configureTestingModule({
                providers: [
                    provideUiScale({ storage: LibMemoryStorage, applyToDocument: false }),
                ],
            });
            const svc = TestBed.inject(LibUiScaleService);
            svc.preference.set(1.5);
            TestBed.tick();

            expect(svc.effective()).toBeCloseTo(1.65, 6);
            expect(root.style.getPropertyValue(LIB_UI_SCALE_CSS_PROPERTY)).toBe('');
        });
    });

    describe('without provideUiScale()', () => {
        it('is inert: effective 1, no DOM write, no storage write, rootFontPx is the default', () => {
            setViewportWidth(3840);
            localStorage.setItem(LIB_UI_SCALE_STORAGE_KEY, '1.5');
            TestBed.configureTestingModule({});
            const setProperty = vi.spyOn(root.style, 'setProperty');
            const svc = TestBed.inject(LibUiScaleService);
            svc.preference.set(1.5);
            TestBed.tick();

            expect(svc.enabled).toBe(false);
            expect(svc.preference()).toBe(1.5);
            expect(svc.effective()).toBe(1);
            expect(svc.rootFontPx()).toBe(svc.defaultFontPx);
            expect(setProperty).not.toHaveBeenCalledWith(LIB_UI_SCALE_CSS_PROPERTY, expect.anything());
            expect(localStorage.getItem(LIB_UI_SCALE_STORAGE_KEY)).toBe('1.5');
            setProperty.mockRestore();
        });
    });

    describe('under SSR (no window)', () => {
        it('is inert even with the provider, and touches neither the DOM nor storage', () => {
            const setProperty = vi.fn();
            const storage = new LibMemoryStorage();
            storage.setItem(LIB_UI_SCALE_STORAGE_KEY, '1.25');
            const serverDocument = {
                defaultView: null,
                body: null,
                documentElement: { style: { setProperty } },
            };
            TestBed.configureTestingModule({
                providers: [
                    { provide: DOCUMENT, useValue: serverDocument },
                    provideUiScale({ storage }),
                ],
            });
            const svc = TestBed.inject(LibUiScaleService);
            TestBed.tick();

            expect(svc.enabled).toBe(false);
            expect(svc.effective()).toBe(1);
            expect(svc.fluidDefault()).toBe(1);
            expect(svc.preference()).toBe(1);
            expect(svc.defaultFontPx).toBe(16);
            expect(svc.rootFontPx()).toBe(16);
            expect(setProperty).not.toHaveBeenCalled();
        });
    });
});
