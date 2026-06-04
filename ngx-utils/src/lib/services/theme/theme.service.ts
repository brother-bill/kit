import type { OnDestroy } from '@angular/core';
import { inject, Injectable, signal, computed, PLATFORM_ID } from '@angular/core';
import type { Observable } from 'rxjs';
import { BehaviorSubject, combineLatest, map, Subject, takeUntil, tap } from 'rxjs';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';

/**
 * Theme Mode - Controls light/dark color scheme
 */
export enum ThemeMode {
    LIGHT = 'light',
    DARK = 'dark',
}

/**
 * Theme Look - Controls visual style (Material Design vs Retro)
 */
export enum ThemeLook {
    MATERIAL = 'material',
    RETRO = 'retro',
}

/**
 * @deprecated Use ThemeMode instead
 */
export const AppTheme = ThemeMode;
/**
 * @deprecated Use ThemeMode instead
 */
export type AppTheme = ThemeMode;

export const THEME_MODE_KEY = 'user-theme-mode';
export const THEME_LOOK_KEY = 'user-theme-look';
/** @deprecated Use THEME_MODE_KEY instead */
export const themeKey = THEME_MODE_KEY;

/**
 * Full theme configuration
 */
export interface ThemeConfig {
    mode: ThemeMode;
    look: ThemeLook;
}

@Injectable({
    providedIn: 'root',
})
export class ThemeService implements OnDestroy {
    private document = inject(DOCUMENT);
    private platformId = inject(PLATFORM_ID);
    private destroy$ = new Subject<void>();
    private initialized$ = new BehaviorSubject(false);

    // Theme Mode (light/dark)
    private readonly mode$$ = new BehaviorSubject<ThemeMode>(this.getInitialMode());
    public readonly mode$: Observable<ThemeMode> = this.mode$$.asObservable();
    public readonly isDarkMode$: Observable<boolean> = this.mode$.pipe(
        map(mode => mode === ThemeMode.DARK),
    );

    // Theme Look (material/retro)
    private readonly look$$ = new BehaviorSubject<ThemeLook>(this.getInitialLook());
    public readonly look$: Observable<ThemeLook> = this.look$$.asObservable();
    public readonly isRetro$: Observable<boolean> = this.look$.pipe(
        map(look => look === ThemeLook.RETRO),
    );

    // Combined theme config
    public readonly config$: Observable<ThemeConfig> = combineLatest([this.mode$, this.look$]).pipe(
        map(([mode, look]) => ({ mode, look })),
    );

    // Signal-based API for modern Angular
    public readonly mode = signal<ThemeMode>(this.mode$$.value);
    public readonly look = signal<ThemeLook>(this.look$$.value);
    public readonly isDarkMode = computed(() => this.mode() === ThemeMode.DARK);
    public readonly isRetro = computed(() => this.look() === ThemeLook.RETRO);

    /**
     * @deprecated Use mode$ instead
     */
    public readonly theme$ = this.mode$;

    public init(): void {
        if (this.initialized$.value) return;

        // Sync signals with subjects
        this.mode$.pipe(takeUntil(this.destroy$)).subscribe(mode => this.mode.set(mode));
        this.look$.pipe(takeUntil(this.destroy$)).subscribe(look => this.look.set(look));

        // Apply theme on changes
        this.config$
            .pipe(
                tap(config => this.applyTheme(config)),
                takeUntil(this.destroy$),
            )
            .subscribe();

        this.initialized$.next(true);
    }

    public ngOnDestroy(): void {
        this.mode$$.complete();
        this.look$$.complete();
        this.destroy$.next();
        this.destroy$.complete();
    }

    // ==========================================
    // MODE (light/dark) methods
    // ==========================================

    public toggleMode(): void {
        const newMode = this.mode$$.value === ThemeMode.LIGHT ? ThemeMode.DARK : ThemeMode.LIGHT;
        this.setMode(newMode);
    }

    public setMode(mode: ThemeMode): void {
        this.mode$$.next(mode);
    }

    /**
     * @deprecated Use toggleMode() instead
     */
    public toggleTheme(): void {
        this.toggleMode();
    }

    /**
     * @deprecated Use setMode() instead
     */
    public setTheme(theme: ThemeMode): void {
        this.setMode(theme);
    }

    // ==========================================
    // LOOK (material/retro) methods
    // ==========================================

    public toggleLook(): void {
        const newLook =
            this.look$$.value === ThemeLook.MATERIAL ? ThemeLook.RETRO : ThemeLook.MATERIAL;
        this.setLook(newLook);
    }

    public setLook(look: ThemeLook): void {
        this.look$$.next(look);
    }

    // ==========================================
    // Combined methods
    // ==========================================

    public setConfig(config: Partial<ThemeConfig>): void {
        if (config.mode !== undefined) {
            this.setMode(config.mode);
        }
        if (config.look !== undefined) {
            this.setLook(config.look);
        }
    }

    // ==========================================
    // Private methods
    // ==========================================

    private applyTheme(config: ThemeConfig): void {
        // Skip on server - theme will be applied after hydration
        if (!isPlatformBrowser(this.platformId)) {
            return;
        }

        const { mode, look } = config;
        const root = this.document.documentElement;

        // Persist to localStorage
        localStorage.setItem(THEME_MODE_KEY, mode);
        localStorage.setItem(THEME_LOOK_KEY, look);

        // Apply mode classes
        root.classList.remove('light', 'dark');
        root.classList.add(mode);

        // Apply look classes
        root.classList.remove('look-material', 'look-retro');
        root.classList.add(`look-${look}`);

        // Set color-scheme for browser native elements
        root.style.colorScheme = mode;
    }

    private getInitialMode(): ThemeMode {
        // Return default on server
        if (!isPlatformBrowser(this.platformId)) {
            return ThemeMode.LIGHT;
        }

        const savedMode = localStorage.getItem(THEME_MODE_KEY);
        if (!savedMode) {
            const prefersDark = this.document.defaultView?.matchMedia(
                '(prefers-color-scheme: dark)',
            ).matches;
            return prefersDark ? ThemeMode.DARK : ThemeMode.LIGHT;
        }
        return this.isValidMode(savedMode) ? savedMode : ThemeMode.LIGHT;
    }

    private getInitialLook(): ThemeLook {
        // Return default on server
        if (!isPlatformBrowser(this.platformId)) {
            return ThemeLook.MATERIAL;
        }

        const savedLook = localStorage.getItem(THEME_LOOK_KEY);
        return this.isValidLook(savedLook) ? savedLook : ThemeLook.MATERIAL;
    }

    private isValidMode(mode: string | null): mode is ThemeMode {
        return Object.values(ThemeMode).includes(mode as ThemeMode);
    }

    private isValidLook(look: string | null): look is ThemeLook {
        return Object.values(ThemeLook).includes(look as ThemeLook);
    }
}
