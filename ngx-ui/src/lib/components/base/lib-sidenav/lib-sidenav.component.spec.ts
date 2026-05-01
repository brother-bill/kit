import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect, vi } from 'vitest';
import type { MatSidenav } from '@angular/material/sidenav';
import { LibSidenavComponent } from './lib-sidenav.component';

/**
 * NOTE: rendering <mat-sidenav> requires @angular/animations, which is NOT installed in
 * this monorepo. So we don't render the template. Instead we instantiate the component
 * class via TestBed.runInInjectionContext, override the private viewChild signal with a
 * mock MatSidenav, and assert that open/close/toggle proxy correctly.
 */

@Component({
    standalone: true,
    template: '',
})
class EmptyHost {}

describe('LibSidenavComponent', () => {
    it('open() proxies to MatSidenav.open()', () => {
        TestBed.configureTestingModule({ imports: [EmptyHost] });
        const sidenav = TestBed.runInInjectionContext(() => new LibSidenavComponent());
        const fakeMatSidenav = {
            open: vi.fn().mockReturnValue('opened'),
            close: vi.fn(),
            toggle: vi.fn(),
        } as unknown as MatSidenav;
        // Replace the private viewChild signal with a function returning our fake.
        (sidenav as unknown as { innerSidenavRef: () => MatSidenav })['innerSidenavRef'] = () =>
            fakeMatSidenav;

        const result = sidenav.open();
        expect(fakeMatSidenav.open).toHaveBeenCalledTimes(1);
        expect(result).toBe('opened');
    });

    it('close() proxies to MatSidenav.close()', () => {
        TestBed.configureTestingModule({ imports: [EmptyHost] });
        const sidenav = TestBed.runInInjectionContext(() => new LibSidenavComponent());
        const fakeMatSidenav = {
            open: vi.fn(),
            close: vi.fn().mockReturnValue('closed'),
            toggle: vi.fn(),
        } as unknown as MatSidenav;
        (sidenav as unknown as { innerSidenavRef: () => MatSidenav })['innerSidenavRef'] = () =>
            fakeMatSidenav;

        const result = sidenav.close();
        expect(fakeMatSidenav.close).toHaveBeenCalledTimes(1);
        expect(result).toBe('closed');
    });

    it('toggle() proxies to MatSidenav.toggle()', () => {
        TestBed.configureTestingModule({ imports: [EmptyHost] });
        const sidenav = TestBed.runInInjectionContext(() => new LibSidenavComponent());
        const fakeMatSidenav = {
            open: vi.fn(),
            close: vi.fn(),
            toggle: vi.fn().mockReturnValue('toggled'),
        } as unknown as MatSidenav;
        (sidenav as unknown as { innerSidenavRef: () => MatSidenav })['innerSidenavRef'] = () =>
            fakeMatSidenav;

        const result = sidenav.toggle();
        expect(fakeMatSidenav.toggle).toHaveBeenCalledTimes(1);
        expect(result).toBe('toggled');
    });

    it('matSidenav getter returns the underlying MatSidenav instance', () => {
        TestBed.configureTestingModule({ imports: [EmptyHost] });
        const sidenav = TestBed.runInInjectionContext(() => new LibSidenavComponent());
        const fakeMatSidenav = { tag: 'fake' } as unknown as MatSidenav;
        (sidenav as unknown as { innerSidenavRef: () => MatSidenav })['innerSidenavRef'] = () =>
            fakeMatSidenav;
        expect(sidenav.matSidenav).toBe(fakeMatSidenav);
    });

    it('exposes the documented set of input signals with sensible defaults', () => {
        // Smoke test: the input surface area is part of the public API. Defaults guard
        // against accidental "everything is required" regressions.
        TestBed.configureTestingModule({ imports: [EmptyHost] });
        const sidenav = TestBed.runInInjectionContext(() => new LibSidenavComponent());
        expect(sidenav.mode()).toBe('over');
        expect(sidenav.opened()).toBe(false);
        expect(sidenav.position()).toBe('start');
        expect(sidenav.disableClose()).toBe(false);
        expect(sidenav.autoFocus()).toBe(true);
        expect(sidenav.fixedInViewport()).toBe(false);
        expect(sidenav.fixedTopGap()).toBe(0);
        expect(sidenav.fixedBottomGap()).toBe(0);
        expect(sidenav.sections()).toEqual([]);
    });
});

// Suppress unused-import warning in strict mode.
void signal;
