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
import { LIB_SESSION_STORAGE, LIB_STORAGE, type LibStorage } from './lib-storage';

/**
 * Where a persisted signal keeps its value: `'local'` ({@link LIB_STORAGE},
 * the default), `'session'` ({@link LIB_SESSION_STORAGE}, for one tab's
 * visit), or a {@link LibStorage} of your own.
 */
export type PersistedSignalStorage = 'local' | 'session' | LibStorage;

/** What both {@link persistedSignal} and {@link persistedRawSignal} take. */
interface PersistedSignalBaseOptions<T> {
    /**
     * The value while nothing usable is stored: nothing saved yet, or a
     * value the signal cannot read back.
     */
    initial: T;
    /** Where to persist. Default `'local'`, from the injection context or `injector`. */
    storage?: PersistedSignalStorage;
    /** The injector to read the storage token from, outside an injection context. */
    injector?: Injector;
    /** The signal's equality. A write it calls equal changes nothing, and is not saved. */
    equal?: ValueEqualityFn<T>;
}

export interface PersistedSignalOptions<T> extends PersistedSignalBaseOptions<T> {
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
}

export interface PersistedRawSignalOptions<T> extends PersistedSignalBaseOptions<T> {
    /**
     * Turns the stored string back into a `T`, or returns `undefined` to
     * drop it (the signal starts at `initial`). Storage is user-editable:
     * validate, never cast. A throw counts as `undefined`.
     */
    parse: (raw: string) => T | undefined;
    /**
     * The string to store for a value, or `undefined` to store nothing for it
     * (it still applies, unsaved). A throw counts as `undefined`.
     */
    serialize: (value: T) => string | undefined;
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
 * Needs an injection context for {@link LIB_STORAGE}, unless `storage` is a
 * {@link LibStorage} or `injector` is given. `storage: 'session'` keeps it
 * for the tab's visit instead ({@link LIB_SESSION_STORAGE}).
 *
 * For a key an app already wrote in its own format, see
 * {@link persistedRawSignal}.
 */
export function persistedSignal<T>(
    key: string,
    options: PersistedSignalOptions<T>,
): WritableSignal<T> {
    const storage = resolveStorage(options, persistedSignal);
    return storedSignal(storage, key, options, {
        decode: raw => {
            const stored: unknown = JSON.parse(raw);
            if (!isEnvelope(stored) || stored.v !== options.version) return undefined;
            return options.parse(stored.value);
        },
        encode: value => JSON.stringify({ v: options.version, value } satisfies Envelope),
    });
}

/**
 * {@link persistedSignal} for a key whose stored string is already fixed:
 * `'true'`, `'1'`, a bare id, a JSON array an earlier build wrote. No
 * envelope and no version; `parse` and `serialize` own the format, so a
 * value saved before the signal existed reads back unchanged.
 *
 * ```ts
 * readonly rail = persistedRawSignal('ttb.sidenav.rail', {
 *     initial: false,
 *     parse: raw => raw === 'true',
 *     serialize: String,
 * });
 * ```
 *
 * Reads once, writes synchronously, never throws on storage, and needs an
 * injection context unless `storage` is a {@link LibStorage} or `injector`
 * is given, exactly like {@link persistedSignal}. Prefer that for a new key:
 * its version lets the shape change later. For a plain boolean, see
 * {@link persistedBooleanSignal}.
 */
export function persistedRawSignal<T>(
    key: string,
    options: PersistedRawSignalOptions<T>,
): WritableSignal<T> {
    const storage = resolveStorage(options, persistedRawSignal);
    return storedSignal(storage, key, options, {
        decode: options.parse,
        encode: options.serialize,
    });
}

/**
 * A boolean kept as `'true'`/`'false'`: anything else stored reads as
 * `initial`. A {@link persistedRawSignal}, so the format is the one an app's
 * hand-rolled `localStorage` toggle already wrote.
 */
export function persistedBooleanSignal(
    key: string,
    initial: boolean,
    options: Omit<PersistedSignalBaseOptions<boolean>, 'initial'> = {},
): WritableSignal<boolean> {
    return persistedRawSignal(key, {
        ...options,
        initial,
        parse: raw => (raw === 'true' ? true : raw === 'false' ? false : undefined),
        serialize: String,
    });
}

interface Codec<T> {
    /** The stored string as a `T`, or `undefined` to start at `initial`. May throw. */
    decode: (raw: string) => T | undefined;
    /** The string to store, or `undefined` to store nothing. May throw. */
    encode: (value: T) => string | undefined;
}

function storedSignal<T>(
    storage: LibStorage,
    key: string,
    options: PersistedSignalBaseOptions<T>,
    codec: Codec<T>,
): WritableSignal<T> {
    const equal: ValueEqualityFn<T> = options.equal ?? Object.is;
    const inner = signal<T>(read(storage, key, options.initial, codec), { equal });

    const write = (value: T): void => {
        if (equal(untracked(inner), value)) return;
        inner.set(value);
        save(storage, key, value, codec);
    };

    const wrapped = (() => inner()) as WritableSignal<T>;
    wrapped[SIGNAL] = inner[SIGNAL];
    wrapped.set = write;
    wrapped.update = updater => write(updater(untracked(inner)));
    wrapped.asReadonly = () => inner.asReadonly();
    return wrapped;
}

function resolveStorage(
    options: Pick<PersistedSignalBaseOptions<unknown>, 'storage' | 'injector'>,
    caller: Parameters<typeof assertInInjectionContext>[0],
): LibStorage {
    const storage = options.storage ?? 'local';
    if (typeof storage !== 'string') return storage;
    const token = storage === 'session' ? LIB_SESSION_STORAGE : LIB_STORAGE;
    if (options.injector) return options.injector.get(token);
    assertInInjectionContext(caller);
    return inject(token);
}

function read<T>(storage: LibStorage, key: string, initial: T, codec: Codec<T>): T {
    try {
        const raw = storage.getItem(key);
        if (raw === null) return initial;
        const value = codec.decode(raw);
        // Only `undefined` drops: `null` may be a legitimate T.
        if (value === undefined) return initial;
        return value;
    } catch {
        return initial;
    }
}

function save<T>(storage: LibStorage, key: string, value: T, codec: Codec<T>): void {
    let raw: string | undefined;
    try {
        raw = codec.encode(value);
    } catch {
        return; // does not serialise: it applies this session, unsaved
    }
    if (raw === undefined) return;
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
