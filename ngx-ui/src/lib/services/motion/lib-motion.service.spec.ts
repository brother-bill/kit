import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { LIB_MOTION_REDUCED_CLASS, LibMotionService } from './lib-motion.service';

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

    it('reflects the app-level opt-out onto the document so CSS honours it too', () => {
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
});
