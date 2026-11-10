import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { LIB_MOTION_REDUCED_CLASS, LibMotionService } from './lib-motion.service';
import { reducedMotion } from './reduced-motion';

/**
 * jsdom has no layout engine and does not resolve custom properties inherited
 * from a stylesheet, but it does return one set inline on the element being
 * queried. Every token read here is therefore set inline on the element the
 * service will resolve against.
 */
describe('LibMotionService', () => {
    let root: HTMLElement;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        root = document.documentElement;
    });

    afterEach(() => {
        reducedMotion.setOverride(undefined);
        root.removeAttribute('style');
        root.classList.remove(LIB_MOTION_REDUCED_CLASS);
        document.body.innerHTML = '';
    });

    it('reads a duration token off the document and parses milliseconds', () => {
        root.style.setProperty('--ui-motion-duration-base', '220ms');
        const svc = TestBed.inject(LibMotionService);

        expect(svc.duration('base')).toBe(220);
    });

    it('parses seconds as well as milliseconds, because the build emits both', () => {
        // esbuild rewrites `220ms` to `.22s` in production CSS, so the parser
        // has to accept the form it will actually meet.
        root.style.setProperty('--ui-motion-duration-slow', '.32s');
        const svc = TestBed.inject(LibMotionService);

        expect(svc.duration('slow')).toBe(320);
    });

    it('falls back to the documented default when no stylesheet is loaded', () => {
        const svc = TestBed.inject(LibMotionService);

        expect(svc.duration('base')).toBe(220);
        expect(svc.easing('enter')).toBe('cubic-bezier(0.05, 0.7, 0.1, 1)');
    });

    it('resolves a token against a locally reduced subtree, not the document', () => {
        root.style.setProperty('--ui-motion-duration-base', '220ms');
        const host = document.createElement('div');
        host.style.setProperty('--ui-motion-duration-base', '1ms');
        document.body.append(host);

        const svc = TestBed.inject(LibMotionService);

        expect(svc.duration('base')).toBe(220);
        expect(svc.duration('base', host)).toBe(1);
    });

    it('falls back to 1ms rather than 0 when motion is off and no token resolves', () => {
        // A zero-length transition fires no transitionend; anything awaiting one
        // would hang for exactly the users who asked for reduced motion.
        const svc = TestBed.inject(LibMotionService);
        svc.disabled.set(true);

        expect(svc.duration('base')).toBe(1);
    });

    it('reflects the app-level opt-out onto the document so CSS honors it too', () => {
        const svc = TestBed.inject(LibMotionService);
        TestBed.tick();
        expect(root.classList.contains(LIB_MOTION_REDUCED_CLASS)).toBe(false);

        svc.disabled.set(true);
        TestBed.tick();
        expect(root.classList.contains(LIB_MOTION_REDUCED_CLASS)).toBe(true);
        expect(svc.enabled()).toBe(false);

        svc.disabled.set(false);
        TestBed.tick();
        expect(root.classList.contains(LIB_MOTION_REDUCED_CLASS)).toBe(false);
        expect(svc.enabled()).toBe(true);
    });

    it('runs animate() at 1ms when motion is off instead of skipping it', () => {
        const svc = TestBed.inject(LibMotionService);
        svc.disabled.set(true);

        const el = document.createElement('div');
        el.style.setProperty('--ui-motion-duration-base', '1ms');
        document.body.append(el);

        let seen: number | undefined;
        el.animate = ((_kf: unknown, opts: KeyframeAnimationOptions) => {
            seen = opts.duration as number;
            return { finished: Promise.resolve() } as unknown as Animation;
        }) as Element['animate'];

        svc.animate(el, [{ opacity: 0 }, { opacity: 1 }]);

        expect(seen).toBe(1);
    });

    it('accepts a raw duration for the exceptional case', () => {
        const svc = TestBed.inject(LibMotionService);
        const el = document.createElement('div');
        document.body.append(el);

        let seen: number | undefined;
        el.animate = ((_kf: unknown, opts: KeyframeAnimationOptions) => {
            seen = opts.duration as number;
            return { finished: Promise.resolve() } as unknown as Animation;
        }) as Element['animate'];

        svc.animate(el, [{ opacity: 0 }], { duration: 600 });

        expect(seen).toBe(600);
    });

    describe('and the framework-free reducedMotion store', () => {
        it('pushes the app-level opt-out into the store, so canvas code sees it', () => {
            const svc = TestBed.inject(LibMotionService);
            TestBed.tick();
            expect(reducedMotion.get()).toBe(false);

            svc.disabled.set(true);
            TestBed.tick();
            expect(reducedMotion.get()).toBe(true);

            svc.disabled.set(false);
            TestBed.tick();
            expect(reducedMotion.get()).toBe(false);
            expect(reducedMotion.override()).toBeUndefined();
        });

        it('turns enabled() off, and puts the class on, for an override set outside Angular', () => {
            const svc = TestBed.inject(LibMotionService);
            TestBed.tick();

            reducedMotion.setOverride(true);
            TestBed.tick();
            expect(svc.enabled()).toBe(false);
            expect(root.classList.contains(LIB_MOTION_REDUCED_CLASS)).toBe(true);

            reducedMotion.setOverride(undefined);
            TestBed.tick();
            expect(svc.enabled()).toBe(true);
            expect(root.classList.contains(LIB_MOTION_REDUCED_CLASS)).toBe(false);
        });

        it('honours an explicit "motion on" override against the OS, and leaves prefersReduced as the OS answer', () => {
            const original = window.matchMedia;
            window.matchMedia = vi.fn().mockImplementation((query: string) => ({
                matches: true,
                media: query,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
            })) as unknown as typeof window.matchMedia;
            try {
                const svc = TestBed.inject(LibMotionService);
                expect(svc.enabled()).toBe(false);

                reducedMotion.setOverride(false);
                expect(svc.enabled()).toBe(true);
                expect(svc.prefersReduced()).toBe(true);
            } finally {
                window.matchMedia = original;
            }
        });

        it('does not clear an override it did not set', () => {
            reducedMotion.setOverride(true);
            const svc = TestBed.inject(LibMotionService);
            TestBed.tick();

            svc.disabled.set(true);
            TestBed.tick();
            svc.disabled.set(false);
            TestBed.tick();

            expect(reducedMotion.override()).toBe(true);
        });

        it('does not re-assert its opt-out over a later explicit choice', () => {
            const svc = TestBed.inject(LibMotionService);
            svc.disabled.set(true);
            TestBed.tick();

            reducedMotion.setOverride(false);
            TestBed.tick();

            expect(reducedMotion.override()).toBe(false);
        });

        it('releases its own override when the injector is destroyed', () => {
            const svc = TestBed.inject(LibMotionService);
            svc.disabled.set(true);
            TestBed.tick();
            expect(reducedMotion.get()).toBe(true);

            TestBed.resetTestingModule();

            expect(reducedMotion.override()).toBeUndefined();
        });

        it('tracks the OS setting live through the store', () => {
            const listeners = new Set<() => void>();
            const state = { matches: false };
            const original = window.matchMedia;
            window.matchMedia = vi.fn().mockImplementation((query: string) => ({
                get matches() {
                    return state.matches;
                },
                media: query,
                addEventListener: (_: string, l: () => void) => listeners.add(l),
                removeEventListener: (_: string, l: () => void) => listeners.delete(l),
            })) as unknown as typeof window.matchMedia;
            try {
                const svc = TestBed.inject(LibMotionService);
                expect(svc.enabled()).toBe(true);

                state.matches = true;
                for (const l of listeners) l();

                expect(svc.prefersReduced()).toBe(true);
                expect(svc.enabled()).toBe(false);
            } finally {
                window.matchMedia = original;
            }
        });
    });
});
