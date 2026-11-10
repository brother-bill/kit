import {
    assertInInjectionContext,
    inject,
    signal,
    untracked,
    type Injector,
    type ValueEqualityFn,
    type WritableSignal,
} from '@angular/core';
import { SIGNAL } from '@angular/core/primitives/signals';
import { LIB_STORAGE, type LibStorage } from './lib-storage';

export interface PersistedSignalOptions<T> {
    /**
     * The value while nothing usable is stored: nothing saved yet, a value
     * saved under another `version`, one that is not JSON, or one `parse`
     * rejects.
     */
    initial: T;
    /**
     * The stored shape's version. Bump it whenever the shape changes: a value
     * saved under any other version is dropped (the signal starts at
     * `initial`), never half-read.
     */
    version: number;
    /**
     * Turns what was stored (already JSON-parsed and out of its envelope)
     * back into a `T`, or returns `undefined` to drop it. Storage is
     * user-editable and outlives every deploy: validate, never cast. A
     * throw counts as `undefined`.
     */
    parse: (stored: unknown) => T | undefined;
    /** Where to persist. Default: {@link LIB_STORAGE} from the injection context or `injector`. */
    storage?: LibStorage;
    /** The injector to read {@link LIB_STORAGE} from, outside an injection context. */
    injector?: Injector;
    /** The signal's equality. A write it calls equal changes nothing, and is not saved. */
    equal?: ValueEqualityFn<T>;
}

/** What is saved under the key: the value, tagged with its shape's version. */
interface Envelope {
    v: number;
    value: unknown;
}

/**
 * A `WritableSignal` that starts from the value saved under `key` and saves
 * every change back, as versioned JSON (`{"v":1,"value":…}`).
 *
 * ```ts
 * readonly density = persistedSignal<'compact' | 'comfortable'>('ttb.density', {
 *     initial: 'comfortable',
 *     version: 1,
 *     parse: v => (v === 'compact' || v === 'comfortable' ? v : undefined),
 * });
 * ```
 *
 * - **Reads once**, at creation. A missing, unparseable, other-version or
 *   rejected value reads as `initial`, and nothing is written until the
 *   first change, so a newer build's value survives an older build's read.
 * - **Writes synchronously** in `set`/`update`, not from an effect: no
 *   injection context is needed afterwards, and a reload straight after a
 *   change keeps it. A value that does not serialise (a cycle, a `BigInt`)
 *   still applies; it is just not saved.
 * - **Never throws** on storage: blocked, full or absent storage leaves a
 *   signal that works for the session (see {@link safeLocalStorage}).
 * - Does not follow other tabs' writes (`storage` events).
 *
 * Needs an injection context for {@link LIB_STORAGE}, unless `storage` or
 * `injector` is given.
 */
export function persistedSignal<T>(
    key: string,
    options: PersistedSignalOptions<T>,
): WritableSignal<T> {
    const storage = options.storage ?? resolveStorage(options.injector);
    const equal: ValueEqualityFn<T> = options.equal ?? Object.is;
    const inner = signal<T>(read(storage, key, options), { equal });

    const write = (value: T): void => {
        if (equal(untracked(inner), value)) return;
        inner.set(value);
        save(storage, key, options.version, value);
    };

    const wrapped = (() => inner()) as WritableSignal<T>;
    wrapped[SIGNAL] = inner[SIGNAL];
    wrapped.set = write;
    wrapped.update = updater => write(updater(untracked(inner)));
    wrapped.asReadonly = () => inner.asReadonly();
    return wrapped;
}

function resolveStorage(injector: Injector | undefined): LibStorage {
    if (injector) return injector.get(LIB_STORAGE);
    assertInInjectionContext(persistedSignal);
    return inject(LIB_STORAGE);
}

function read<T>(storage: LibStorage, key: string, options: PersistedSignalOptions<T>): T {
    try {
        const raw = storage.getItem(key);
        if (raw === null) return options.initial;
        const stored: unknown = JSON.parse(raw);
        if (!isEnvelope(stored) || stored.v !== options.version) return options.initial;
        const value = options.parse(stored.value);
        // Only `undefined` drops: `null` may be a legitimate T.
        if (value === undefined) return options.initial;
        return value;
    } catch {
        return options.initial;
    }
}

function save(storage: LibStorage, key: string, version: number, value: unknown): void {
    let raw: string;
    try {
        raw = JSON.stringify({ v: version, value } satisfies Envelope);
    } catch {
        return; // does not serialise: it applies this session, unsaved
    }
    try {
        storage.setItem(key, raw);
    } catch {
        /* a provided storage that throws despite LibStorage's contract */
    }
}

function isEnvelope(value: unknown): value is Envelope {
    return (
        typeof value === 'object' &&
        value !== null &&
        !Array.isArray(value) &&
        typeof (value as { v?: unknown }).v === 'number'
    );
}
