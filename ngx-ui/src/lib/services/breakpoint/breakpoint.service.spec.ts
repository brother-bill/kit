import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach } from 'vitest';
import { BreakpointObserver } from '@angular/cdk/layout';
import type { Observable } from 'rxjs';
import { firstValueFrom } from 'rxjs';
import { BreakpointService } from './breakpoint.service';

describe('BreakpointService', () => {
    let svc: BreakpointService;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [BreakpointService, BreakpointObserver],
        });
        svc = TestBed.inject(BreakpointService);
    });

    it('observe(query) returns an Observable that emits a BreakpointState', async () => {
        const obs$: Observable<unknown> = svc.observe('(min-width: 0px)');
        const result = (await firstValueFrom(obs$)) as {
            matches: boolean;
            breakpoints: Record<string, boolean>;
        };

        // The CDK observer always returns an object with these shape keys, even in jsdom
        // where matchMedia is mocked to never match.
        expect(result).toBeDefined();
        expect(typeof result.matches).toBe('boolean');
        expect(result.breakpoints).toBeDefined();
    });

    it('isMatched returns a boolean for the given query', () => {
        // jsdom's mocked matchMedia returns matches:false for all queries.
        // Just assert the contract: returns a boolean (not undefined/null).
        const result = svc.isMatched('(min-width: 9999px)');
        expect(typeof result).toBe('boolean');
        expect(result).toBe(false);
    });

    it('exposes responsive$ as an Observable that emits a ResponsiveState', async () => {
        const state = await firstValueFrom(svc.responsive$);
        // Spot-check a couple of fields on the mapped state.
        expect(state.currentBreakpoint).toBeDefined();
        expect(typeof state.isHandset).toBe('boolean');
        expect(typeof state.isWeb).toBe('boolean');
    });

    it('boolean breakpoint observables (isHandset$, isTablet$, isWeb$) emit booleans', async () => {
        const handset = await firstValueFrom(svc.isHandset$);
        const tablet = await firstValueFrom(svc.isTablet$);
        const web = await firstValueFrom(svc.isWeb$);
        expect(typeof handset).toBe('boolean');
        expect(typeof tablet).toBe('boolean');
        expect(typeof web).toBe('boolean');
    });

    // ============================================================
    // Signal API
    // ============================================================

    it('current returns one of the named breakpoints', () => {
        const name = svc.current();
        expect(['xs', 'sm', 'md', 'lg', 'xl']).toContain(name);
    });

    it('semantic accessors are partition-correct: exactly one of phone/tablet/desktop is true', () => {
        const phone = svc.isPhone();
        const tablet = svc.isTablet();
        const desktop = svc.isDesktop();
        // Exactly one of these three must be true at any width >= 0.
        expect([phone, tablet, desktop].filter(Boolean).length).toBe(1);
    });

    it('isCompact === isPhone || isTablet (the < md union)', () => {
        const compact = svc.isCompact();
        const phoneOrTablet = svc.isPhone() || svc.isTablet();
        expect(compact).toBe(phoneOrTablet);
    });

    it('isAtOrAbove("md") matches isDesktop', () => {
        expect(svc.isAtOrAbove('md')()).toBe(svc.isDesktop());
    });

    it('isBelow("md") matches isCompact', () => {
        expect(svc.isBelow('md')()).toBe(svc.isCompact());
    });

    it('isBetween("sm", "md") matches isTablet', () => {
        expect(svc.isBetween('sm', 'md')()).toBe(svc.isTablet());
    });
});
