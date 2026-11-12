import { ApplicationInitStatus, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { LIB_STORAGE, LibMemoryStorage } from '../../storage/lib-storage';
import {
    ThemeService,
    ThemeMode,
    ThemeLook,
    ThemeContrast,
    THEME_CONTRAST_KEY,
    THEME_LOOK_KEY,
    THEME_MODE_KEY,
    provideTheme,
} from './theme.service';

/**
 * Controllable stand-in for a MediaQueryList: the test-setup mock never
 * fires 'change', so these specs install their own registry that can.
 */
class MockMediaQueryList {
    public matches = false;
    public onchange = null;
    private readonly listeners = new Set<(event: { matches: boolean }) => void>();

    constructor(public readonly media: string) {}

    public addEventListener(_type: string, listener: (event: { matches: boolean }) => void): void {
        this.listeners.add(listener);
    }

    public removeEventListener(
        _type: string,
        listener: (event: { matches: boolean }) => void,
    ): void {
        this.listeners.delete(listener);
    }

    public dispatchEvent(): boolean {
        return true;
    }

    /** Simulate the OS colour scheme changing. */
    public emit(matches: boolean): void {
        this.matches = matches;
        this.listeners.forEach(listener => listener({ matches }));
    }
}

describe('ThemeService', () => {
    let queries: Map<string, MockMediaQueryList>;
    let darkQuery: MockMediaQueryList;

    const mediaQuery = (query: string): MockMediaQueryList => {
        let mql = queries.get(query);
        if (!mql) {
            mql = new MockMediaQueryList(query);
            queries.set(query, mql);
        }
        return mql;
    };

    beforeEach(() => {
        localStorage.clear();
        document.documentElement.classList.remove(
            'light',
            'dark',
            'look-material',
            'look-retro',
            'contrast-high',
        );

        queries = new Map();
        window.matchMedia = vi.fn(mediaQuery) as unknown as typeof window.matchMedia;
        darkQuery = mediaQuery('(prefers-color-scheme: dark)');
    });

    const createService = (): ThemeService => {
        const service = TestBed.inject(ThemeService);
        service.init();
        return service;
    };

    describe('defaults', () => {
        it('defaults to SYSTEM when nothing is stored', () => {
            const service = createService();

            expect(service.mode()).toBe(ThemeMode.SYSTEM);
            expect(localStorage.getItem(THEME_MODE_KEY)).toBe('system');
        });

        it('resolves SYSTEM to light when the OS prefers light', () => {
            darkQuery.matches = false;
            const service = createService();

            expect(service.resolvedMode()).toBe(ThemeMode.LIGHT);
            expect(service.isDarkMode()).toBe(false);
            expect(document.documentElement.classList.contains('light')).toBe(true);
            expect(document.documentElement.classList.contains('dark')).toBe(false);
        });

        it('resolves SYSTEM to dark when the OS prefers dark', () => {
            darkQuery.matches = true;
            const service = createService();

            expect(service.mode()).toBe(ThemeMode.SYSTEM);
            expect(service.resolvedMode()).toBe(ThemeMode.DARK);
            expect(service.isDarkMode()).toBe(true);
            expect(document.documentElement.classList.contains('dark')).toBe(true);
        });
    });

    describe('stored pins keep working', () => {
        it('a stored "dark" pins dark even when the OS prefers light', () => {
            localStorage.setItem(THEME_MODE_KEY, 'dark');
            darkQuery.matches = false;
            const service = createService();

            expect(service.mode()).toBe(ThemeMode.DARK);
            expect(service.resolvedMode()).toBe(ThemeMode.DARK);
            expect(document.documentElement.classList.contains('dark')).toBe(true);
            expect(localStorage.getItem(THEME_MODE_KEY)).toBe('dark');
        });

        it('a stored "light" pins light even when the OS prefers dark', () => {
            localStorage.setItem(THEME_MODE_KEY, 'light');
            darkQuery.matches = true;
            const service = createService();

            expect(service.mode()).toBe(ThemeMode.LIGHT);
            expect(service.resolvedMode()).toBe(ThemeMode.LIGHT);
            expect(document.documentElement.classList.contains('light')).toBe(true);
        });

        it('an invalid stored value falls back to SYSTEM', () => {
            localStorage.setItem(THEME_MODE_KEY, 'sepia');
            const service = createService();

            expect(service.mode()).toBe(ThemeMode.SYSTEM);
        });
    });

    describe('live OS colour-scheme changes', () => {
        it('in SYSTEM mode, a media-query change flips the html class', () => {
            darkQuery.matches = false;
            const service = createService();
            expect(document.documentElement.classList.contains('light')).toBe(true);

            darkQuery.emit(true);

            expect(document.documentElement.classList.contains('dark')).toBe(true);
            expect(document.documentElement.classList.contains('light')).toBe(false);
            expect(document.documentElement.style.colorScheme).toBe('dark');
            expect(service.resolvedMode()).toBe(ThemeMode.DARK);
            expect(service.isDarkMode()).toBe(true);
            // The stored preference stays SYSTEM — the OS change is not a pin
            expect(service.mode()).toBe(ThemeMode.SYSTEM);
            expect(localStorage.getItem(THEME_MODE_KEY)).toBe('system');

            darkQuery.emit(false);

            expect(document.documentElement.classList.contains('light')).toBe(true);
            expect(service.resolvedMode()).toBe(ThemeMode.LIGHT);
        });

        it('in pinned mode, the same media-query change does NOT flip the class', () => {
            localStorage.setItem(THEME_MODE_KEY, 'light');
            darkQuery.matches = false;
            const service = createService();

            darkQuery.emit(true);

            expect(document.documentElement.classList.contains('light')).toBe(true);
            expect(document.documentElement.classList.contains('dark')).toBe(false);
            expect(service.resolvedMode()).toBe(ThemeMode.LIGHT);
            expect(service.isDarkMode()).toBe(false);
        });

        it('isDarkMode$ tracks OS changes while in SYSTEM mode', () => {
            darkQuery.matches = false;
            const service = createService();
            const seen: boolean[] = [];
            service.isDarkMode$.subscribe(isDark => seen.push(isDark));

            darkQuery.emit(true);
            darkQuery.emit(false);

            expect(seen).toEqual([false, true, false]);
        });
    });

    describe('mode switching', () => {
        it('toggleMode pins the opposite of the currently resolved mode', () => {
            darkQuery.matches = true;
            const service = createService();
            expect(service.resolvedMode()).toBe(ThemeMode.DARK);

            service.toggleMode();

            expect(service.mode()).toBe(ThemeMode.LIGHT);
            expect(localStorage.getItem(THEME_MODE_KEY)).toBe('light');

            // Now pinned: OS changes no longer apply
            darkQuery.emit(false);
            darkQuery.emit(true);
            expect(document.documentElement.classList.contains('light')).toBe(true);
        });

        it('setMode(SYSTEM) returns to following the OS', () => {
            localStorage.setItem(THEME_MODE_KEY, 'dark');
            darkQuery.matches = false;
            const service = createService();
            expect(service.resolvedMode()).toBe(ThemeMode.DARK);

            service.setMode(ThemeMode.SYSTEM);

            expect(localStorage.getItem(THEME_MODE_KEY)).toBe('system');
            expect(service.resolvedMode()).toBe(ThemeMode.LIGHT);
            expect(document.documentElement.classList.contains('light')).toBe(true);

            darkQuery.emit(true);
            expect(service.resolvedMode()).toBe(ThemeMode.DARK);
            expect(document.documentElement.classList.contains('dark')).toBe(true);
        });
    });

    describe('look and contrast are untouched by mode resolution', () => {
        it('applies look and contrast classes alongside a resolved SYSTEM mode', () => {
            darkQuery.matches = true;
            const service = createService();
            service.setLook(ThemeLook.RETRO);
            service.setContrast(ThemeContrast.HIGH);

            const classes = document.documentElement.classList;
            expect(classes.contains('dark')).toBe(true);
            expect(classes.contains('look-retro')).toBe(true);
            expect(classes.contains('contrast-high')).toBe(true);
        });
    });

    // Audit LIB-11: with site data blocked (or in a sandboxed iframe) merely
    // reading `window.localStorage` throws a SecurityError. The service runs
    // during bootstrap, so a throw here took the whole app down.
    describe('with site data blocked (reading localStorage throws)', () => {
        let original: PropertyDescriptor | undefined;

        beforeEach(() => {
            original = Object.getOwnPropertyDescriptor(window, 'localStorage');
            Object.defineProperty(window, 'localStorage', {
                configurable: true,
                get() {
                    throw new DOMException('The operation is insecure.', 'SecurityError');
                },
            });
        });

        afterEach(() => {
            if (original) Object.defineProperty(window, 'localStorage', original);
            else delete (window as { localStorage?: Storage }).localStorage;
        });

        it('constructs and inits on the defaults instead of throwing', () => {
            expect(() => window.localStorage).toThrow();
            darkQuery.matches = true;

            const service = createService();

            expect(service.mode()).toBe(ThemeMode.SYSTEM);
            expect(service.look()).toBe(ThemeLook.MATERIAL);
            expect(service.contrast()).toBe(ThemeContrast.STANDARD);
            expect(document.documentElement.classList.contains('dark')).toBe(true);
        });

        it('still applies a change for the session, unsaved', () => {
            const service = createService();

            expect(() => service.setMode(ThemeMode.DARK)).not.toThrow();
            service.setLook(ThemeLook.RETRO);

            expect(service.mode()).toBe(ThemeMode.DARK);
            expect(document.documentElement.classList.contains('dark')).toBe(true);
            expect(document.documentElement.classList.contains('look-retro')).toBe(true);
        });
    });

    describe('LIB_STORAGE', () => {
        it('reads and writes the preference through an injected storage, as raw strings', () => {
            // Raw, not JSON: tt-marketing's pre-paint script reads the mode key as-is.
            const storage = new LibMemoryStorage();
            storage.setItem(THEME_MODE_KEY, 'dark');
            storage.setItem(THEME_LOOK_KEY, 'retro');
            TestBed.configureTestingModule({
                providers: [{ provide: LIB_STORAGE, useValue: storage }],
            });

            const service = createService();
            expect(service.mode()).toBe(ThemeMode.DARK);
            expect(service.look()).toBe(ThemeLook.RETRO);

            service.setContrast(ThemeContrast.HIGH);
            expect(storage.getItem(THEME_MODE_KEY)).toBe('dark');
            expect(storage.getItem(THEME_LOOK_KEY)).toBe('retro');
            expect(storage.getItem(THEME_CONTRAST_KEY)).toBe('high');
            expect(localStorage.getItem(THEME_MODE_KEY)).toBeNull();
        });
    });

    describe('provideTheme', () => {
        const bootstrap = async (look?: ThemeLook): Promise<ThemeService> => {
            TestBed.configureTestingModule({
                providers: [provideTheme(look === undefined ? {} : { look })],
            });
            await TestBed.inject(ApplicationInitStatus).donePromise;
            return TestBed.inject(ThemeService);
        };

        it('applies the stored theme at bootstrap, with no init() of the app’s own', async () => {
            localStorage.setItem(THEME_MODE_KEY, 'dark');
            localStorage.setItem(THEME_LOOK_KEY, 'retro');
            const service = await bootstrap();

            expect(service.mode()).toBe(ThemeMode.DARK);
            expect(service.look()).toBe(ThemeLook.RETRO);
            expect(document.documentElement.classList.contains('dark')).toBe(true);
            expect(document.documentElement.classList.contains('look-retro')).toBe(true);
        });

        it('pins the look: a stale stored look is ignored, and rewritten', async () => {
            localStorage.setItem(THEME_LOOK_KEY, 'retro');
            const service = await bootstrap(ThemeLook.MATERIAL);

            expect(service.look()).toBe(ThemeLook.MATERIAL);
            expect(service.isRetro()).toBe(false);
            const classes = document.documentElement.classList;
            expect(classes.contains('look-material')).toBe(true);
            expect(classes.contains('look-retro')).toBe(false);
            expect(localStorage.getItem(THEME_LOOK_KEY)).toBe('material');
        });

        it('keeps a pinned look through setLook and toggleLook, and the mode still changes', async () => {
            const service = await bootstrap(ThemeLook.MATERIAL);

            service.setLook(ThemeLook.RETRO);
            service.toggleLook();
            service.setConfig({ look: ThemeLook.RETRO, mode: ThemeMode.DARK });

            expect(service.look()).toBe(ThemeLook.MATERIAL);
            expect(document.documentElement.classList.contains('look-retro')).toBe(false);
            expect(service.mode()).toBe(ThemeMode.DARK);
            expect(localStorage.getItem(THEME_LOOK_KEY)).toBe('material');
        });
    });

    describe('server platform', () => {
        it('never calls matchMedia and defaults to SYSTEM', () => {
            TestBed.configureTestingModule({
                providers: [{ provide: PLATFORM_ID, useValue: 'server' }],
            });
            const service = TestBed.inject(ThemeService);
            service.init();

            expect(window.matchMedia).not.toHaveBeenCalled();
            expect(service.mode()).toBe(ThemeMode.SYSTEM);
            expect(service.resolvedMode()).toBe(ThemeMode.LIGHT);
        });
    });
});
