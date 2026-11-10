import { TestBed } from '@angular/core/testing';
import { DOCUMENT } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LIB_STORAGE, LibMemoryStorage, safeLocalStorage } from './lib-storage';
import { LibUiScaleMemoryStorage } from '../services/ui-scale/lib-ui-scale.service';
import { LibGamepadBindingsMemoryStorage } from '../services/gamepad/remap/lib-gamepad-bindings.service';

/**
 * A window whose `localStorage` getter throws, as a sandboxed iframe's or a
 * page's with site data blocked does (a `SecurityError` on the read itself).
 */
const blockedView = (): Window =>
    Object.defineProperty({}, 'localStorage', {
        get() {
            throw new DOMException('The operation is insecure.', 'SecurityError');
        },
    }) as Window;

/** A window whose storage reads fine but refuses every write (quota full). */
const fullView = (): { view: Window; items: Map<string, string> } => {
    const items = new Map<string, string>([['kept', 'old']]);
    const localStorage = {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: () => {
            throw new DOMException('Quota exceeded', 'QuotaExceededError');
        },
    };
    return { view: { localStorage } as unknown as Window, items };
};

const KEY = 'lib-storage-spec';

describe('safeLocalStorage', () => {
    beforeEach(() => localStorage.clear());
    afterEach(() => localStorage.clear());

    it('reads and writes the window’s localStorage', () => {
        const storage = safeLocalStorage(window);
        storage.setItem(KEY, 'a');
        expect(localStorage.getItem(KEY)).toBe('a');
        localStorage.setItem(KEY, 'b');
        expect(storage.getItem(KEY)).toBe('b');
        expect(storage.getItem('missing')).toBeNull();
    });

    it('reads null and drops writes, without throwing, when reading localStorage throws', () => {
        const storage = safeLocalStorage(blockedView());
        expect(() => storage.setItem(KEY, 'a')).not.toThrow();
        expect(storage.getItem(KEY)).toBeNull();
    });

    it('drops a write the quota refuses, and keeps reading', () => {
        const { view, items } = fullView();
        const storage = safeLocalStorage(view);
        expect(() => storage.setItem('kept', 'new')).not.toThrow();
        expect(items.get('kept')).toBe('old');
        expect(storage.getItem('kept')).toBe('old');
    });

    it.each([
        ['no window (SSR)', null],
        ['a window without localStorage', {} as Window],
    ])('is empty and silent with %s', (_, view) => {
        const storage = safeLocalStorage(view);
        expect(() => storage.setItem(KEY, 'a')).not.toThrow();
        expect(storage.getItem(KEY)).toBeNull();
    });
});

describe('LIB_STORAGE', () => {
    beforeEach(() => localStorage.clear());
    afterEach(() => localStorage.clear());

    it('defaults to the document’s localStorage', () => {
        const storage = TestBed.inject(LIB_STORAGE);
        storage.setItem(KEY, 'x');
        expect(localStorage.getItem(KEY)).toBe('x');
    });

    it('defaults to a storage that never throws when the document’s window blocks it', () => {
        TestBed.configureTestingModule({
            providers: [{ provide: DOCUMENT, useValue: { defaultView: blockedView() } }],
        });
        const storage = TestBed.inject(LIB_STORAGE);
        expect(() => storage.setItem(KEY, 'x')).not.toThrow();
        expect(storage.getItem(KEY)).toBeNull();
    });

    it('can be overridden with LibMemoryStorage, leaving localStorage untouched', () => {
        TestBed.configureTestingModule({
            providers: [{ provide: LIB_STORAGE, useClass: LibMemoryStorage }],
        });
        const storage = TestBed.inject(LIB_STORAGE);
        storage.setItem(KEY, 'x');
        expect(storage.getItem(KEY)).toBe('x');
        expect(localStorage.getItem(KEY)).toBeNull();
    });
});

describe('LibMemoryStorage', () => {
    it('stores per instance and forgets on a new one', () => {
        const one = new LibMemoryStorage();
        one.setItem(KEY, 'a');
        expect(one.getItem(KEY)).toBe('a');
        expect(one.getItem('missing')).toBeNull();
        expect(new LibMemoryStorage().getItem(KEY)).toBeNull();
    });

    it('is the class behind both deprecated per-service names', () => {
        expect(LibUiScaleMemoryStorage).toBe(LibMemoryStorage);
        expect(LibGamepadBindingsMemoryStorage).toBe(LibMemoryStorage);
        expect(new LibUiScaleMemoryStorage()).toBeInstanceOf(LibMemoryStorage);
    });
});
