import { inject, Injectable, OnDestroy } from '@angular/core';
import {
    BehaviorSubject,
    map,
    Observable,
    Subject,
    takeUntil,
    tap,
} from 'rxjs';
import { DOCUMENT } from '@angular/common';

export enum AppTheme {
    LIGHT = 'light',
    DARK = 'dark',
}

export const themeKey = 'user-theme';

@Injectable({
    providedIn: 'root',
})
export class ThemeService implements OnDestroy {
    private document = inject(DOCUMENT);
    private readonly theme$$ = new BehaviorSubject(this.getInitialTheme());
    private destroy$ = new Subject<void>();
    private initialized$ = new BehaviorSubject(false);

    public readonly theme$: Observable<AppTheme> = this.theme$$.asObservable();
    public readonly isDarkMode$: Observable<boolean> = this.theme$.pipe(
        map(theme => theme === AppTheme.DARK),
    );

    public init() {
        if (this.initialized$.value) return;

        this.theme$
            .pipe(
                tap(theme => this.applyTheme(theme)),
                takeUntil(this.destroy$),
            )
            .subscribe();

        this.initialized$.next(true);
    }

    public ngOnDestroy(): void {
        this.theme$$.complete();
        this.destroy$.next();
        this.destroy$.complete();
    }

    public toggleTheme(): void {
        const newTheme =
            this.theme$$.value === AppTheme.LIGHT
                ? AppTheme.DARK
                : AppTheme.LIGHT;
        this.theme$$.next(newTheme);
    }

    public setTheme(theme: AppTheme): void {
        this.theme$$.next(theme);
    }

    private applyTheme(theme: AppTheme): void {
        localStorage.setItem(themeKey, theme);

        if (theme === AppTheme.DARK) {
            this.document.documentElement.classList.add('dark');
        } else {
            this.document.documentElement.classList.remove('dark');
        }
    }

    private getInitialTheme(): AppTheme {
        const savedTheme = localStorage.getItem(themeKey);
        if (!savedTheme) {
            const prefersDark = this.document.defaultView?.matchMedia(
                '(prefers-color-scheme: dark)',
            ).matches;
            return prefersDark ? AppTheme.DARK : AppTheme.LIGHT;
        }
        return this.isValidTheme(savedTheme) ? savedTheme : AppTheme.LIGHT;
    }

    private isValidTheme(theme: string | null): theme is AppTheme {
        return Object.values(AppTheme).includes(theme as AppTheme);
    }
}
