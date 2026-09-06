import { Injectable, computed, inject, type Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import type { BreakpointState } from '@angular/cdk/layout';
import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import type { Observable } from 'rxjs';
import { distinctUntilChanged, map, shareReplay } from 'rxjs';

/**
 * App-wide breakpoint thresholds (in CSS pixels). The `xs` floor of `320` matches
 * WCAG 2.1 Success Criterion 1.4.10 Reflow, which requires content to reflow at
 * a 320×256 viewport without two-dimensional scrolling. Every UI component must
 * remain functional and readable at `xs`.
 *
 * Mirrored at the CSS layer in `libs/ngx-ui/src/lib/styles/_breakpoints.scss` —
 * keep the two in lockstep when adjusting values.
 */
export const LIB_BREAKPOINTS = {
    /** WCAG 1.4.10 Reflow floor — smallest supported viewport width. */
    xs: 320,
    /** Phone landscape / small tablet portrait. */
    sm: 600,
    /** Tablet portrait → desktop. The historical `isCompact` boundary in tt-budget. */
    md: 960,
    /** Comfortable desktop. */
    lg: 1280,
    /** Large desktop. */
    xl: 1920,
} as const;

export type LibBreakpointName = keyof typeof LIB_BREAKPOINTS;

/**
 * Legacy state shape — kept for the rxjs-era `responsive$` observable. New code
 * should prefer the signal accessors (`isPhone`, `isTablet`, `isDesktop`,
 * `current`) on this service.
 */
export interface ResponsiveState {
    isXSmall: boolean;
    isSmall: boolean;
    isMedium: boolean;
    isLarge: boolean;
    isXLarge: boolean;
    isHandset: boolean;
    isTablet: boolean;
    isWeb: boolean;
    isHandsetPortrait: boolean;
    isHandsetLandscape: boolean;
    isTabletPortrait: boolean;
    isTabletLandscape: boolean;
    currentBreakpoint: string;
}

/**
 * Signal-first responsive viewport service.
 *
 * **Recommended usage** (templates and signal-driven `computed`s):
 * ```ts
 * private readonly bp = inject(BreakpointService);
 *
 * // Toggling layout
 * @if (bp.isPhone()) { ... } @else { ... }
 *
 * // Deriving a class
 * protected readonly density = computed(() => bp.isPhone() ? 'tight' : 'comfy');
 * ```
 *
 * **Declarative templates** — pair with `LibIfBreakpointDirective`:
 * ```html
 * <div *libIfBreakpoint="'desktop'">Only at md and above</div>
 * <div *libIfBreakpoint="'compact'">Phone or tablet</div>
 * ```
 *
 * **CSS** — mirror the same thresholds via SCSS mixins:
 * ```scss
 * @use '@singularity/ngx-ui/styles/breakpoints' as bp;
 * .panel { padding: 1rem; @include bp.below(md) { padding: 0.5rem; } }
 * ```
 *
 * The legacy rxjs API (`responsive$`, `isHandset$`, `observe()`, `isMatched()`)
 * is preserved for back-compat with consumers that haven't migrated yet.
 */
/**
 * px → em at the 16px initial-font-size ratio, for media-query strings. In
 * media-query context `1em` is the browser's *initial* font size (the user's
 * default-font-size setting), so em queries move with enlarged text — WCAG
 * 2.2 SC 1.4.4 — while resolving to the same pixel thresholds at the factory
 * 16px default. Mirrors `to-em()` in `_breakpoints.scss`; keep in lockstep.
 */
const toEm = (px: number): string => `${px / 16}em`;

/**
 * Mutually-exclusive media queries — one per breakpoint band. CDK fires the
 * observable when ANY of these flips its match status, which happens exactly
 * when crossing a band boundary. The `name` is what we surface as `current()`.
 */
const BAND_QUERIES: readonly { name: LibBreakpointName; query: string }[] = [
    { name: 'xs', query: `(max-width: ${toEm(LIB_BREAKPOINTS.sm - 1)})` },
    {
        name: 'sm',
        query: `(min-width: ${toEm(LIB_BREAKPOINTS.sm)}) and (max-width: ${toEm(LIB_BREAKPOINTS.md - 1)})`,
    },
    {
        name: 'md',
        query: `(min-width: ${toEm(LIB_BREAKPOINTS.md)}) and (max-width: ${toEm(LIB_BREAKPOINTS.lg - 1)})`,
    },
    {
        name: 'lg',
        query: `(min-width: ${toEm(LIB_BREAKPOINTS.lg)}) and (max-width: ${toEm(LIB_BREAKPOINTS.xl - 1)})`,
    },
    { name: 'xl', query: `(min-width: ${toEm(LIB_BREAKPOINTS.xl)})` },
];

/** Numeric ordering for `isAtOrAbove` / `isBelow` / `isBetween` math. */
const BAND_INDEX: Readonly<Record<LibBreakpointName, number>> = {
    xs: 0,
    sm: 1,
    md: 2,
    lg: 3,
    xl: 4,
};

@Injectable({
    providedIn: 'root',
})
export class BreakpointService {
    private readonly breakpointObserver = inject(BreakpointObserver);

    // ============================================================
    // Signal API (preferred — modern, synchronous, signal-tracked)
    // ============================================================

    /**
     * Current named breakpoint — `xs | sm | md | lg | xl`. Driven by CDK's
     * `BreakpointObserver`, which listens to `MediaQueryList` change events.
     * Re-emits exactly when the viewport crosses a band boundary.
     *
     * In SSR (no `window`) defaults to `'lg'` so server renders prefer desktop
     * layouts; the client re-evaluates on first match.
     */
    readonly current: Signal<LibBreakpointName> = toSignal(
        this.breakpointObserver.observe(BAND_QUERIES.map(b => b.query)).pipe(
            map(state => BAND_QUERIES.find(b => state.breakpoints[b.query])?.name ?? 'lg'),
            distinctUntilChanged(),
            shareReplay({ bufferSize: 1, refCount: true }),
        ),
        { initialValue: this.detectInitialBand() },
    );

    /** Width is below the WCAG floor (320). Should never match — guard for catastrophic CSS. */
    readonly isMicro = computed(
        () =>
            typeof window !== 'undefined' &&
            window.innerWidth < LIB_BREAKPOINTS.xs &&
            this.current() === 'xs',
    );

    /** `xs` band (< 600). Phone in portrait or landscape. */
    readonly isPhone = computed(() => this.current() === 'xs');

    /** `sm` band (600 ≤ w < 960). Tablet portrait. */
    readonly isTablet = computed(() => this.current() === 'sm');

    /**
     * `xs` or `sm` (< 960). Phone OR tablet — anywhere the layout should
     * collapse away from a multi-column desktop UI. The historical "compact"
     * boundary in tt-budget.
     */
    readonly isCompact = computed(() => {
        const c = this.current();
        return c === 'xs' || c === 'sm';
    });

    /** `>= md` (960). Tablet landscape and up — multi-column layouts viable. */
    readonly isDesktop = computed(() => BAND_INDEX[this.current()] >= BAND_INDEX.md);

    /** `>= lg` (1280). Comfortable desktop. */
    readonly isWide = computed(() => BAND_INDEX[this.current()] >= BAND_INDEX.lg);

    /** `>= xl` (1920). Large desktop / 4K. */
    readonly isExtraWide = computed(() => this.current() === 'xl');

    /** True if the viewport is at or above the named breakpoint. */
    isAtOrAbove(name: LibBreakpointName): Signal<boolean> {
        return computed(() => BAND_INDEX[this.current()] >= BAND_INDEX[name]);
    }

    /** True if the viewport is strictly below the named breakpoint. */
    isBelow(name: LibBreakpointName): Signal<boolean> {
        return computed(() => BAND_INDEX[this.current()] < BAND_INDEX[name]);
    }

    /** True if `min <= viewport < max`. Half-open like CSS media queries. */
    isBetween(min: LibBreakpointName, max: LibBreakpointName): Signal<boolean> {
        return computed(() => {
            const i = BAND_INDEX[this.current()];
            return i >= BAND_INDEX[min] && i < BAND_INDEX[max];
        });
    }

    // ============================================================
    // Legacy rxjs API (preserved for back-compat — prefer signals)
    // ============================================================

    public readonly responsive$: Observable<ResponsiveState> = this.breakpointObserver
        .observe([
            Breakpoints.XSmall,
            Breakpoints.Small,
            Breakpoints.Medium,
            Breakpoints.Large,
            Breakpoints.XLarge,
            Breakpoints.Handset,
            Breakpoints.Tablet,
            Breakpoints.Web,
            Breakpoints.HandsetPortrait,
            Breakpoints.HandsetLandscape,
            Breakpoints.TabletPortrait,
            Breakpoints.TabletLandscape,
        ])
        .pipe(
            map((state: BreakpointState) => this.mapToResponsiveState(state)),
            shareReplay({ bufferSize: 1, refCount: true }),
        );

    public readonly isSmall$: Observable<boolean> = this.breakpointObserver
        .observe([Breakpoints.Small])
        .pipe(
            map(result => result.matches),
            shareReplay({ bufferSize: 1, refCount: true }),
        );

    public readonly isHandset$: Observable<boolean> = this.breakpointObserver
        .observe([Breakpoints.Handset])
        .pipe(
            map(result => result.matches),
            shareReplay({ bufferSize: 1, refCount: true }),
        );

    public readonly isHandsetPortrait$: Observable<boolean> = this.breakpointObserver
        .observe([Breakpoints.HandsetPortrait])
        .pipe(
            map(result => result.matches),
            shareReplay({ bufferSize: 1, refCount: true }),
        );

    public readonly isTablet$: Observable<boolean> = this.breakpointObserver
        .observe([Breakpoints.Tablet])
        .pipe(
            map(result => result.matches),
            shareReplay({ bufferSize: 1, refCount: true }),
        );

    public readonly isWeb$: Observable<boolean> = this.breakpointObserver
        .observe([Breakpoints.Web])
        .pipe(
            map(result => result.matches),
            shareReplay({ bufferSize: 1, refCount: true }),
        );

    public isMatched(breakpoint: string | string[]): boolean {
        return this.breakpointObserver.isMatched(breakpoint);
    }

    public observe(breakpoint: string | string[]): Observable<BreakpointState> {
        return this.breakpointObserver.observe(breakpoint);
    }

    // ============================================================
    // Private helpers
    // ============================================================

    /**
     * Synchronous initial-value lookup so `current()` has a real answer before
     * the BreakpointObserver subscription emits. SSR safe — defaults to `'lg'`
     * when no window is present.
     */
    private detectInitialBand(): LibBreakpointName {
        if (typeof window === 'undefined') return 'lg';
        // Evaluate the actual band queries so the initial answer agrees with
        // the observer's em-based thresholds under an enlarged default font.
        if (typeof window.matchMedia === 'function') {
            const band = BAND_QUERIES.find(b => window.matchMedia(b.query).matches);
            if (band) return band.name;
        }
        // Fallback (jsdom mocks matchMedia to match nothing): px compare,
        // which assumes the factory 16px default font.
        const w = window.innerWidth;
        if (w >= LIB_BREAKPOINTS.xl) return 'xl';
        if (w >= LIB_BREAKPOINTS.lg) return 'lg';
        if (w >= LIB_BREAKPOINTS.md) return 'md';
        if (w >= LIB_BREAKPOINTS.sm) return 'sm';
        return 'xs';
    }

    private mapToResponsiveState(state: BreakpointState): ResponsiveState {
        return {
            isXSmall: state.breakpoints[Breakpoints.XSmall] ?? false,
            isSmall: state.breakpoints[Breakpoints.Small] ?? false,
            isMedium: state.breakpoints[Breakpoints.Medium] ?? false,
            isLarge: state.breakpoints[Breakpoints.Large] ?? false,
            isXLarge: state.breakpoints[Breakpoints.XLarge] ?? false,
            isHandset: state.breakpoints[Breakpoints.Handset] ?? false,
            isTablet: state.breakpoints[Breakpoints.Tablet] ?? false,
            isWeb: state.breakpoints[Breakpoints.Web] ?? false,
            isHandsetPortrait: state.breakpoints[Breakpoints.HandsetPortrait] ?? false,
            isHandsetLandscape: state.breakpoints[Breakpoints.HandsetLandscape] ?? false,
            isTabletPortrait: state.breakpoints[Breakpoints.TabletPortrait] ?? false,
            isTabletLandscape: state.breakpoints[Breakpoints.TabletLandscape] ?? false,
            currentBreakpoint: this.getCurrentBreakpoint(state),
        };
    }

    private getCurrentBreakpoint(state: BreakpointState): string {
        if (state.breakpoints[Breakpoints.XSmall]) return 'XSmall';
        if (state.breakpoints[Breakpoints.Small]) return 'Small';
        if (state.breakpoints[Breakpoints.Medium]) return 'Medium';
        if (state.breakpoints[Breakpoints.Large]) return 'Large';
        if (state.breakpoints[Breakpoints.XLarge]) return 'XLarge';
        return 'Unknown';
    }
}
