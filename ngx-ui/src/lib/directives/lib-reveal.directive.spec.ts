import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LibRevealDirective } from './lib-reveal.directive';
import { LibMotionService } from '../services/motion/lib-motion.service';
import { reducedMotion } from '../services/motion/reduced-motion';

@Component({
    standalone: true,
    imports: [LibRevealDirective],
    template: `<section libReveal="120">Content</section>`,
})
class HostComponent {}

/** Records the observers the directive creates, so a test can fire them. */
class FakeIntersectionObserver {
    static instances: FakeIntersectionObserver[] = [];
    observed: Element[] = [];
    disconnected = false;
    constructor(
        readonly callback: IntersectionObserverCallback,
        readonly options?: IntersectionObserverInit,
    ) {
        FakeIntersectionObserver.instances.push(this);
    }
    observe(el: Element) {
        this.observed.push(el);
    }
    disconnect() {
        this.disconnected = true;
    }
    fire(isIntersecting: boolean) {
        this.callback(
            [{ isIntersecting } as IntersectionObserverEntry],
            this as unknown as IntersectionObserver,
        );
    }
}

describe('LibRevealDirective', () => {
    beforeEach(() => {
        FakeIntersectionObserver.instances = [];
        vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
        TestBed.configureTestingModule({ imports: [HostComponent] });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        reducedMotion.setOverride(undefined);
        document.documentElement.classList.remove('ui-motion-reduced');
    });

    /** Place the element `top` pixels down the page before it first renders. */
    function render(top: number) {
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
            top,
        } as DOMRect);
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        TestBed.tick();
        const el: HTMLElement = fixture.nativeElement.querySelector('section');
        return { fixture, el };
    }

    it('carries the stagger delay as a custom property', () => {
        const { el } = render(0);
        expect(el.classList).toContain('lib-reveal');
        expect(el.style.getPropertyValue('--lib-reveal-delay')).toBe('120ms');
    });

    it('leaves an element already on screen visible and unobserved', () => {
        const { el } = render(10);
        expect(el.classList).toContain('lib-reveal--in');
        expect(FakeIntersectionObserver.instances).toHaveLength(0);
    });

    it('hides an element below the fold, then reveals it once it scrolls into view', () => {
        const { fixture, el } = render(window.innerHeight * 2);
        expect(el.classList).not.toContain('lib-reveal--in');

        const [io] = FakeIntersectionObserver.instances;
        expect(io.observed).toEqual([el]);

        io.fire(false);
        fixture.detectChanges();
        expect(el.classList).not.toContain('lib-reveal--in');

        io.fire(true);
        fixture.detectChanges();
        expect(el.classList).toContain('lib-reveal--in');
        expect(io.disconnected).toBe(true);
    });

    it('never hides anything when the app has switched motion off', () => {
        TestBed.inject(LibMotionService).disabled.set(true);
        const { el } = render(window.innerHeight * 2);
        expect(el.classList).toContain('lib-reveal--in');
        expect(FakeIntersectionObserver.instances).toHaveLength(0);
    });

    it('never hides anything when the reducedMotion store says so (e.g. a game setting)', () => {
        reducedMotion.setOverride(true);
        const { el } = render(window.innerHeight * 2);
        expect(el.classList).toContain('lib-reveal--in');
    });

    it('shows a still-hidden element at once when motion is switched off mid-visit', () => {
        const { fixture, el } = render(window.innerHeight * 2);
        expect(el.classList).not.toContain('lib-reveal--in');

        reducedMotion.setOverride(true);
        TestBed.tick();
        fixture.detectChanges();

        expect(el.classList).toContain('lib-reveal--in');
        expect(FakeIntersectionObserver.instances[0].disconnected).toBe(true);
    });

    it('disconnects its observer when destroyed', () => {
        const { fixture } = render(window.innerHeight * 2);
        fixture.destroy();
        expect(FakeIntersectionObserver.instances[0].disconnected).toBe(true);
    });
});
