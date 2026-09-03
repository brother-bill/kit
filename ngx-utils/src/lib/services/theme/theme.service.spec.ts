import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
    ThemeService,
    ThemeMode,
    ThemeLook,
    ThemeContrast,
    THEME_MODE_KEY,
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
