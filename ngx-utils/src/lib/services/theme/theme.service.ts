import type { EnvironmentProviders, OnDestroy } from '@angular/core';
import {
    inject,
    Injectable,
    InjectionToken,
    makeEnvironmentProviders,
    provideAppInitializer,
    signal,
    computed,
    PLATFORM_ID,
} from '@angular/core';
import type { Observable } from 'rxjs';
import {
    BehaviorSubject,
    combineLatest,
    distinctUntilChanged,
    fromEvent,
    map,
    Subject,
    takeUntil,
    tap,
} from 'rxjs';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { LIB_STORAGE } from '../../storage/lib-storage';

/**
 * Theme Mode - Controls light/dark color scheme.
 *
 * SYSTEM follows the OS `prefers-color-scheme` live (including automatic
 * light/dark switches at sunset) and is the default when nothing is stored.
 * LIGHT and DARK are explicit pins that ignore OS changes.
 */
export enum ThemeMode {
    LIGHT = 'light',
    DARK = 'dark',
    SYSTEM = 'system',
}

/**
 * The mode actually applied to the page. SYSTEM always resolves to one of
 * these, so anything rendering the current appearance (not the preference)
 * should consume this type.
 */
export type ResolvedThemeMode = ThemeMode.LIGHT | ThemeMode.DARK;

/**
 * Theme Look - Controls visual style (Material Design vs Retro)
 */
export enum ThemeLook {
    MATERIAL = 'material',
    RETRO = 'retro',
}

/**
 * Theme Contrast - Standard vs high-contrast color roles (WCAG users who
 * need more than AA contrast; maps to the mcu contrast-1.0 palette)
 */
export enum ThemeContrast {
    STANDARD = 'standard',
    HIGH = 'high',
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
export const THEME_CONTRAST_KEY = 'user-theme-contrast';
/** @deprecated Use THEME_MODE_KEY instead */
export const themeKey = THEME_MODE_KEY;

/**
 * Full theme configuration. `mode` is the stored preference — it may be
 * SYSTEM; use `resolvedMode`/`resolvedMode$` for what is actually applied.
 */
export interface ThemeConfig {
    mode: ThemeMode;
    look: ThemeLook;
    contrast: ThemeContrast;
}

/** What an app fixes about its theme. See {@link provideTheme}. */
export interface ThemeOptions {
    /**
     * The only look this app ships CSS for. A stored look (`user-theme-look`,
     * shared by every app on the origin's storage) is ignored, `setLook` and
     * `toggleLook` cannot leave it, and the first apply rewrites the stored
     * value, so the correction sticks. Unset: the stored look applies.
     */
    look?: ThemeLook;
}

/** {@link ThemeOptions} for {@link ThemeService}. Set it with {@link provideTheme}. */
export const THEME_OPTIONS = new InjectionToken<ThemeOptions>('THEME_OPTIONS', {
    providedIn: 'root',
    factory: () => ({}),
});

/**
 * Applies the stored theme at bootstrap ({@link ThemeService.init}), so the
 * first paint is in the user's mode and contrast rather than the default.
 *
 * ```ts
 * // custom-theme.scss ships material only: a stale `retro` must not apply.
 * provideTheme({ look: ThemeLook.MATERIAL }),
 * ```
 */
export function provideTheme(options: ThemeOptions = {}): EnvironmentProviders {
    return makeEnvironmentProviders([
        { provide: THEME_OPTIONS, useValue: options },
        provideAppInitializer(() => inject(ThemeService).init()),
    ]);
}

@Injectable({
    providedIn: 'root',
})
export class ThemeService implements OnDestroy {
    private document = inject(DOCUMENT);
    private platformId = inject(PLATFORM_ID);
    // Never throws: blocked site data reads as "nothing stored" and drops
    // writes, so init() cannot fail on it (audit LIB-11). The theme still
    // applies; it just is not remembered.
    private readonly storage = inject(LIB_STORAGE);
    /** The look {@link provideTheme} fixed, if any. Read before `look$$` starts. */
    private readonly pinnedLook = inject(THEME_OPTIONS).look;
    private destroy$ = new Subject<void>();
    private initialized$ = new BehaviorSubject(false);

    // Live OS preference. Seeded from a one-shot matchMedia read (browser
    // only); init() subscribes to 'change' so SYSTEM mode tracks the OS.
    private readonly systemPrefersDark$$ = new BehaviorSubject<boolean>(
        this.getInitialSystemPrefersDark(),
    );

    // Theme Mode — the stored preference (may be SYSTEM)
    private readonly mode$$ = new BehaviorSubject<ThemeMode>(this.getInitialMode());
    public readonly mode$: Observable<ThemeMode> = this.mode$$.asObservable();

    // The mode actually applied to the page (SYSTEM resolved to light/dark)
    public readonly resolvedMode$: Observable<ResolvedThemeMode> = combineLatest([
        this.mode$,
        this.systemPrefersDark$$,
    ]).pipe(
        map(([mode, prefersDark]) => this.resolveMode(mode, prefersDark)),
        distinctUntilChanged(),
    );
    public readonly isDarkMode$: Observable<boolean> = this.resolvedMode$.pipe(
        map(mode => mode === ThemeMode.DARK),
    );

    // Theme Look (material/retro)
    private readonly look$$ = new BehaviorSubject<ThemeLook>(this.getInitialLook());
    public readonly look$: Observable<ThemeLook> = this.look$$.asObservable();
    public readonly isRetro$: Observable<boolean> = this.look$.pipe(
        map(look => look === ThemeLook.RETRO),
    );

    // Theme Contrast (standard/high)
    private readonly contrast$$ = new BehaviorSubject<ThemeContrast>(this.getInitialContrast());
    public readonly contrast$: Observable<ThemeContrast> = this.contrast$$.asObservable();
    public readonly isHighContrast$: Observable<boolean> = this.contrast$.pipe(
        map(contrast => contrast === ThemeContrast.HIGH),
    );

    // Combined theme config (mode is the stored preference, may be SYSTEM)
    public readonly config$: Observable<ThemeConfig> = combineLatest([
        this.mode$,
        this.look$,
        this.contrast$,
    ]).pipe(map(([mode, look, contrast]) => ({ mode, look, contrast })));

    // Signal-based API for modern Angular
    public readonly mode = signal<ThemeMode>(this.mode$$.value);
    private readonly systemPrefersDark = signal<boolean>(this.systemPrefersDark$$.value);
    public readonly resolvedMode = computed<ResolvedThemeMode>(() =>
        this.resolveMode(this.mode(), this.systemPrefersDark()),
    );
    public readonly look = signal<ThemeLook>(this.look$$.value);
    public readonly contrast = signal<ThemeContrast>(this.contrast$$.value);
    public readonly isDarkMode = computed(() => this.resolvedMode() === ThemeMode.DARK);
    public readonly isRetro = computed(() => this.look() === ThemeLook.RETRO);
    public readonly isHighContrast = computed(() => this.contrast() === ThemeContrast.HIGH);

    /**
     * @deprecated Use mode$ instead
     */
    public readonly theme$ = this.mode$;

    public init(): void {
        if (this.initialized$.value) return;

        // Track the OS color scheme live so SYSTEM mode follows it
        if (isPlatformBrowser(this.platformId)) {
            const mediaQuery = this.document.defaultView?.matchMedia(
                '(prefers-color-scheme: dark)',
            );
            if (mediaQuery) {
                this.systemPrefersDark$$.next(mediaQuery.matches);
                fromEvent<MediaQueryListEvent>(mediaQuery, 'change')
                    .pipe(takeUntil(this.destroy$))
                    .subscribe(event => this.systemPrefersDark$$.next(event.matches));
            }
        }

        // Sync signals with subjects
        this.mode$.pipe(takeUntil(this.destroy$)).subscribe(mode => this.mode.set(mode));
        this.systemPrefersDark$$
            .pipe(takeUntil(this.destroy$))
            .subscribe(prefersDark => this.systemPrefersDark.set(prefersDark));
        this.look$.pipe(takeUntil(this.destroy$)).subscribe(look => this.look.set(look));
        this.contrast$
            .pipe(takeUntil(this.destroy$))
            .subscribe(contrast => this.contrast.set(contrast));

        // Apply theme on preference changes AND live OS scheme changes
        combineLatest([this.config$, this.systemPrefersDark$$])
            .pipe(
                tap(([config, prefersDark]) =>
                    this.applyTheme(config, this.resolveMode(config.mode, prefersDark)),
                ),
                takeUntil(this.destroy$),
            )
            .subscribe();

        this.initialized$.next(true);
    }

    public ngOnDestroy(): void {
        this.mode$$.complete();
        this.look$$.complete();
        this.contrast$$.complete();
        this.systemPrefersDark$$.complete();
        this.destroy$.next();
        this.destroy$.complete();
    }

    // ==========================================
    // MODE (light/dark/system) methods
    // ==========================================

    /**
     * Pins the opposite of the currently *resolved* mode — so toggling out of
     * SYSTEM behaves as the user expects ("it's dark, make it light").
     * Use setMode(ThemeMode.SYSTEM) to return to following the OS.
     */
    public toggleMode(): void {
        const resolved = this.resolveMode(this.mode$$.value, this.systemPrefersDark$$.value);
        this.setMode(resolved === ThemeMode.LIGHT ? ThemeMode.DARK : ThemeMode.LIGHT);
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

    /** Changes the look, unless {@link provideTheme} fixed another. */
    public setLook(look: ThemeLook): void {
        if (this.pinnedLook !== undefined && look !== this.pinnedLook) return;
        this.look$$.next(look);
    }

    // ==========================================
    // CONTRAST (standard/high) methods
    // ==========================================

    public toggleContrast(): void {
        const newContrast =
            this.contrast$$.value === ThemeContrast.STANDARD
                ? ThemeContrast.HIGH
                : ThemeContrast.STANDARD;
        this.setContrast(newContrast);
    }

    public setContrast(contrast: ThemeContrast): void {
        this.contrast$$.next(contrast);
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
        if (config.contrast !== undefined) {
            this.setContrast(config.contrast);
        }
    }

    // ==========================================
    // Private methods
    // ==========================================

    private resolveMode(mode: ThemeMode, prefersDark: boolean): ResolvedThemeMode {
        if (mode === ThemeMode.SYSTEM) {
            return prefersDark ? ThemeMode.DARK : ThemeMode.LIGHT;
        }
        return mode;
    }

    private applyTheme(config: ThemeConfig, resolvedMode: ResolvedThemeMode): void {
        // Skip on server - theme will be applied after hydration
        if (!isPlatformBrowser(this.platformId)) {
            return;
        }

        const { mode, look, contrast } = config;
        const root = this.document.documentElement;

        // Persist the *preference* ('system' round-trips). Raw strings, not
        // JSON: tt-marketing's pre-paint script in index.html reads
        // THEME_MODE_KEY as-is.
        this.storage.setItem(THEME_MODE_KEY, mode);
        this.storage.setItem(THEME_LOOK_KEY, look);
        this.storage.setItem(THEME_CONTRAST_KEY, contrast);

        // Apply the *resolved* mode classes
        root.classList.remove('light', 'dark');
        root.classList.add(resolvedMode);

        // Apply look classes
        root.classList.remove('look-material', 'look-retro');
        root.classList.add(`look-${look}`);

        // Apply contrast class (absent = standard)
        root.classList.toggle('contrast-high', contrast === ThemeContrast.HIGH);

        // Set color-scheme for browser native elements
        root.style.colorScheme = resolvedMode;
    }

    private getInitialSystemPrefersDark(): boolean {
        // matchMedia must never run on the server
        if (!isPlatformBrowser(this.platformId)) {
            return false;
        }

        return (
            this.document.defaultView?.matchMedia('(prefers-color-scheme: dark)').matches ?? false
        );
    }

    private getInitialMode(): ThemeMode {
        // Return default on server
        if (!isPlatformBrowser(this.platformId)) {
            return ThemeMode.SYSTEM;
        }

        const savedMode = this.storage.getItem(THEME_MODE_KEY);
        return this.isValidMode(savedMode) ? savedMode : ThemeMode.SYSTEM;
    }

    private getInitialLook(): ThemeLook {
        if (this.pinnedLook !== undefined) return this.pinnedLook;

        // Return default on server
        if (!isPlatformBrowser(this.platformId)) {
            return ThemeLook.MATERIAL;
        }

        const savedLook = this.storage.getItem(THEME_LOOK_KEY);
        return this.isValidLook(savedLook) ? savedLook : ThemeLook.MATERIAL;
    }

    private getInitialContrast(): ThemeContrast {
        // Return default on server
        if (!isPlatformBrowser(this.platformId)) {
            return ThemeContrast.STANDARD;
        }

        const savedContrast = this.storage.getItem(THEME_CONTRAST_KEY);
        if (!savedContrast) {
            const prefersMore = this.document.defaultView?.matchMedia(
                '(prefers-contrast: more)',
            ).matches;
            return prefersMore ? ThemeContrast.HIGH : ThemeContrast.STANDARD;
        }
        return this.isValidContrast(savedContrast) ? savedContrast : ThemeContrast.STANDARD;
    }

    private isValidMode(mode: string | null): mode is ThemeMode {
        return Object.values(ThemeMode).includes(mode as ThemeMode);
    }

    private isValidLook(look: string | null): look is ThemeLook {
        return Object.values(ThemeLook).includes(look as ThemeLook);
    }

    private isValidContrast(contrast: string | null): contrast is ThemeContrast {
        return Object.values(ThemeContrast).includes(contrast as ThemeContrast);
    }
}
