import { Injectable, inject } from '@angular/core';
import {
    BreakpointObserver,
    Breakpoints,
    BreakpointState,
} from '@angular/cdk/layout';
import { Observable, map, shareReplay } from 'rxjs';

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

@Injectable({
    providedIn: 'root',
})
export class BreakpointService {
    private breakpointObserver = inject(BreakpointObserver);

    /**
     * Observable that emits responsive state changes
     */
    public readonly responsive$: Observable<ResponsiveState> =
        this.breakpointObserver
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
                map((state: BreakpointState) =>
                    this.mapToResponsiveState(state),
                ),
                shareReplay({ bufferSize: 1, refCount: true }),
            );

    public readonly isSmall$: Observable<boolean> = this.breakpointObserver
        .observe([Breakpoints.Small])
        .pipe(
            map(result => result.matches),
            shareReplay({ bufferSize: 1, refCount: true }),
        );

    /**
     * Check if currently matching handset (mobile) breakpoint
     */
    public readonly isHandset$: Observable<boolean> = this.breakpointObserver
        .observe([Breakpoints.Handset])
        .pipe(
            map(result => result.matches),
            shareReplay({ bufferSize: 1, refCount: true }),
        );

    /**
     * Check if currently matching handset portrait breakpoint
     */
    public readonly isHandsetPortrait$: Observable<boolean> =
        this.breakpointObserver.observe([Breakpoints.HandsetPortrait]).pipe(
            map(result => result.matches),
            shareReplay({ bufferSize: 1, refCount: true }),
        );

    /**
     * Check if currently matching tablet breakpoint
     */
    public readonly isTablet$: Observable<boolean> = this.breakpointObserver
        .observe([Breakpoints.Tablet])
        .pipe(
            map(result => result.matches),
            shareReplay({ bufferSize: 1, refCount: true }),
        );

    /**
     * Check if currently matching web (desktop) breakpoint
     */
    public readonly isWeb$: Observable<boolean> = this.breakpointObserver
        .observe([Breakpoints.Web])
        .pipe(
            map(result => result.matches),
            shareReplay({ bufferSize: 1, refCount: true }),
        );

    /**
     * Check if a specific breakpoint is currently matched (synchronous)
     */
    public isMatched(breakpoint: string | string[]): boolean {
        return this.breakpointObserver.isMatched(breakpoint);
    }

    /**
     * Observe custom breakpoint(s)
     */
    public observe(breakpoint: string | string[]): Observable<BreakpointState> {
        return this.breakpointObserver.observe(breakpoint);
    }

    private mapToResponsiveState(state: BreakpointState): ResponsiveState {
        return {
            isXSmall: state.breakpoints[Breakpoints.XSmall] || false,
            isSmall: state.breakpoints[Breakpoints.Small] || false,
            isMedium: state.breakpoints[Breakpoints.Medium] || false,
            isLarge: state.breakpoints[Breakpoints.Large] || false,
            isXLarge: state.breakpoints[Breakpoints.XLarge] || false,
            isHandset: state.breakpoints[Breakpoints.Handset] || false,
            isTablet: state.breakpoints[Breakpoints.Tablet] || false,
            isWeb: state.breakpoints[Breakpoints.Web] || false,
            isHandsetPortrait:
                state.breakpoints[Breakpoints.HandsetPortrait] || false,
            isHandsetLandscape:
                state.breakpoints[Breakpoints.HandsetLandscape] || false,
            isTabletPortrait:
                state.breakpoints[Breakpoints.TabletPortrait] || false,
            isTabletLandscape:
                state.breakpoints[Breakpoints.TabletLandscape] || false,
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
