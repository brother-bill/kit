import { DOCUMENT, Injectable, InjectionToken, inject } from '@angular/core';

/**
 * The slice of the Web Storage API the libs persist through: a string per key.
 *
 * **An implementation must not throw.** That is the point of the type: every
 * caller can read and write without its own try/catch. The default
 * ({@link LIB_STORAGE}) and {@link LibMemoryStorage} both honour it.
 */
export interface LibStorage {
    /** The stored string, or null when there is none or storage is unavailable. */
    getItem(key: string): string | null;
    /** Stores the string; silently does nothing when storage is unavailable or full. */
    setItem(key: string, value: string): void;
    /**
     * Forgets the key; silently does nothing when storage is unavailable.
     * Optional, so a two-method storage still fits; every storage this file
     * builds has it.
     */
    removeItem?(key: string): void;
}

/**
 * `view.localStorage`, behind a {@link LibStorage} that never throws.
 *
 * Merely *reading* `window.localStorage` throws a `SecurityError` in a
 * sandboxed iframe, or with site data blocked; `setItem` throws when the
 * quota is full. Both are "no storage", not errors: a read answers null and
 * a write is dropped, so the app runs on its defaults for the session.
 * Without a window (SSR) it is the same. The property is read on every
 * call, never cached.
 */
export function safeLocalStorage(view: Window | null | undefined): LibStorage {
    return safeWebStorage(() => view?.localStorage);
}

/**
 * {@link safeLocalStorage} for `view.sessionStorage`: what lasts for the
 * tab's session (a greeting shown once per visit), behind the same
 * never-throwing {@link LibStorage}.
 */
export function safeSessionStorage(view: Window | null | undefined): LibStorage {
    return safeWebStorage(() => view?.sessionStorage);
}

function safeWebStorage(read: () => Storage | null | undefined): LibStorage {
    const storage = (): Storage | null => {
        try {
            return read() ?? null;
        } catch {
            return null;
        }
    };
    return {
        getItem(key: string): string | null {
            try {
                return storage()?.getItem(key) ?? null;
            } catch {
                return null;
            }
        },
        setItem(key: string, value: string): void {
            try {
                storage()?.setItem(key, value);
            } catch {
                /* storage full or unavailable: the value still applies this session */
            }
        },
        removeItem(key: string): void {
            try {
                storage()?.removeItem(key);
            } catch {
                /* storage unavailable: there is nothing to remove */
            }
        },
    };
}

/**
 * Where the libs persist user preferences (theme, UI scale, gamepad
 * bindings, panel widths). Default: the document's `localStorage`, through
 * {@link safeLocalStorage}, so blocked storage never throws.
 *
 * Override it for a whole injector, e.g. in a spec or a story, so nothing
 * leaks between them or into the real `localStorage`:
 *
 * ```ts
 * providers: [{ provide: LIB_STORAGE, useClass: LibMemoryStorage }]
 * ```
 *
 * A provided value must honour {@link LibStorage}'s contract: never throw.
 */
export const LIB_STORAGE = new InjectionToken<LibStorage>('LIB_STORAGE', {
    providedIn: 'root',
    factory: () => safeLocalStorage(inject(DOCUMENT).defaultView),
});

/**
 * {@link LIB_STORAGE}'s per-tab twin: the document's `sessionStorage`,
 * through {@link safeSessionStorage}. For state that should last a visit,
 * not forever. Override it the same way, with {@link LibMemoryStorage}.
 */
export const LIB_SESSION_STORAGE = new InjectionToken<LibStorage>('LIB_SESSION_STORAGE', {
    providedIn: 'root',
    factory: () => safeSessionStorage(inject(DOCUMENT).defaultView),
});

/**
 * A {@link LibStorage} that forgets on reload. For specs and stories, where
 * a value set by one must not leak into the next, and nothing should touch
 * the real `localStorage`.
 */
@Injectable()
export class LibMemoryStorage implements LibStorage {
    private readonly items = new Map<string, string>();

    getItem(key: string): string | null {
        return this.items.get(key) ?? null;
    }

    setItem(key: string, value: string): void {
        this.items.set(key, value);
    }

    removeItem(key: string): void {
        this.items.delete(key);
    }
}
