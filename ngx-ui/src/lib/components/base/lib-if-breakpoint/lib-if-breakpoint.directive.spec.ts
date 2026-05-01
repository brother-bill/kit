import { TestBed } from '@angular/core/testing';
import { Component, signal, type Signal, type WritableSignal } from '@angular/core';
import { describe, it, expect, beforeEach } from 'vitest';
import { LibIfBreakpointDirective, type LibBreakpointMatcher } from './lib-if-breakpoint.directive';
import { BreakpointService } from '../../../services/breakpoint/breakpoint.service';

/**
 * Stub `BreakpointService` exposing the same signal API the directive consumes.
 * Each test sets the appropriate signal directly so we don't depend on jsdom's
 * `window.innerWidth` (which is awkward to mutate mid-test) or on CDK's
 * BreakpointObserver microtask plumbing.
 */
function makeStub() {
    const isPhone = signal(false);
    const isTablet = signal(false);
    const isCompact = signal(false);
    const isDesktop = signal(false);
    const isWide = signal(false);
    const isExtraWide = signal(false);
    return {
        isPhone: isPhone as Signal<boolean>,
        isTablet: isTablet as Signal<boolean>,
        isCompact: isCompact as Signal<boolean>,
        isDesktop: isDesktop as Signal<boolean>,
        isWide: isWide as Signal<boolean>,
        isExtraWide: isExtraWide as Signal<boolean>,
        // Writable handles for tests
        _phone: isPhone,
        _tablet: isTablet,
        _compact: isCompact,
        _desktop: isDesktop,
        _wide: isWide,
        _extraWide: isExtraWide,
    };
}

@Component({
    standalone: true,
    imports: [LibIfBreakpointDirective],
    template: `
        <div data-host>
            <span *libIfBreakpoint="matcher(); else other" data-shown>shown</span>
            <ng-template #other><span data-other>else</span></ng-template>
        </div>
    `,
})
class HostComponent {
    matcher: WritableSignal<LibBreakpointMatcher | LibBreakpointMatcher[]> = signal<
        LibBreakpointMatcher | LibBreakpointMatcher[]
    >('phone');
}

describe('LibIfBreakpointDirective', () => {
    let stub: ReturnType<typeof makeStub>;

    beforeEach(() => {
        stub = makeStub();
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [{ provide: BreakpointService, useValue: stub }],
        });
    });

    it('renders the primary template when the matcher is true', () => {
        stub._phone.set(true);
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.matcher.set('phone');
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('[data-shown]')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('[data-other]')).toBeNull();
    });

    it('renders the else template when the matcher is false', () => {
        stub._phone.set(false);
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.matcher.set('phone');
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('[data-shown]')).toBeNull();
        expect(fixture.nativeElement.querySelector('[data-other]')).not.toBeNull();
    });

    it('switches branches when the underlying signal flips', () => {
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.matcher.set('desktop');
        stub._desktop.set(false);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[data-shown]')).toBeNull();
        expect(fixture.nativeElement.querySelector('[data-other]')).not.toBeNull();

        stub._desktop.set(true);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[data-shown]')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('[data-other]')).toBeNull();
    });

    it('treats an array as OR — any match renders the primary branch', () => {
        // Tablet only — phone false, tablet true. Matcher: ['phone', 'tablet'].
        stub._phone.set(false);
        stub._tablet.set(true);
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.matcher.set(['phone', 'tablet']);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[data-shown]')).not.toBeNull();
    });

    it("'compact' is true when phone-or-tablet is true", () => {
        stub._compact.set(true);
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.matcher.set('compact');
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[data-shown]')).not.toBeNull();
    });

    it('handles every supported matcher name', () => {
        const cases: { name: LibBreakpointMatcher; setter: WritableSignal<boolean> }[] = [
            { name: 'phone', setter: stub._phone },
            { name: 'tablet', setter: stub._tablet },
            { name: 'compact', setter: stub._compact },
            { name: 'desktop', setter: stub._desktop },
            { name: 'wide', setter: stub._wide },
            { name: 'extraWide', setter: stub._extraWide },
        ];
        for (const { name, setter } of cases) {
            setter.set(true);
            const fixture = TestBed.createComponent(HostComponent);
            fixture.componentInstance.matcher.set(name);
            fixture.detectChanges();
            expect(fixture.nativeElement.querySelector('[data-shown]')).not.toBeNull();
            setter.set(false);
            fixture.detectChanges();
            expect(fixture.nativeElement.querySelector('[data-shown]')).toBeNull();
            fixture.destroy();
        }
    });
});
