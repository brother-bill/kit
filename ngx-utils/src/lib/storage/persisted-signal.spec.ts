import { TestBed } from '@angular/core/testing';
import { Injector, computed, effect, isSignal, runInInjectionContext } from '@angular/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { LIB_SESSION_STORAGE, LIB_STORAGE, LibMemoryStorage, type LibStorage } from './lib-storage';
import {
    persistedBooleanSignal,
    persistedRawSignal,
    persistedSignal,
    type PersistedRawSignalOptions,
    type PersistedSignalOptions,
} from './persisted-signal';

type Density = 'compact' | 'comfortable';

const KEY = 'spec.density';

const DENSITY: PersistedSignalOptions<Density> = {
    initial: 'comfortable',
    version: 1,
    parse: v => (v === 'compact' || v === 'comfortable' ? v : undefined),
};

let storage: LibMemoryStorage;

/** A persisted signal in the TestBed's injection context, on `storage` via LIB_STORAGE. */
const density = (options: Partial<PersistedSignalOptions<Density>> = {}) =>
    TestBed.runInInjectionContext(() => persistedSignal<Density>(KEY, { ...DENSITY, ...options }));

const saved = (key = KEY): unknown => {
    const raw = storage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
};

let session: LibMemoryStorage;

beforeEach(() => {
    storage = new LibMemoryStorage();
    session = new LibMemoryStorage();
    TestBed.configureTestingModule({
        providers: [
            { provide: LIB_STORAGE, useValue: storage },
            { provide: LIB_SESSION_STORAGE, useValue: session },
        ],
    });
});

describe('persistedSignal — reading', () => {
    it('starts at initial, and writes nothing, when nothing is stored', () => {
        const value = density();
        expect(value()).toBe('comfortable');
        expect(storage.getItem(KEY)).toBeNull();
    });

    it('starts from the value saved under its version', () => {
        storage.setItem(KEY, JSON.stringify({ v: 1, value: 'compact' }));
        expect(density()()).toBe('compact');
    });

    it.each([
        ['another version', JSON.stringify({ v: 2, value: 'compact' })],
        ['no version', JSON.stringify({ value: 'compact' })],
        ['a bare value (no envelope)', JSON.stringify('compact')],
        ['an array', '[1]'],
        ['null', 'null'],
        ['not JSON', 'compact'],
        ['an empty string', ''],
        ['a value parse rejects', JSON.stringify({ v: 1, value: 'cosy' })],
    ])('starts at initial on %s, and leaves it stored until the first change', (_, raw) => {
        storage.setItem(KEY, raw);
        const value = density();
        expect(value()).toBe('comfortable');
        expect(storage.getItem(KEY)).toBe(raw);
    });

    it('treats a parse that throws as a rejected value', () => {
        storage.setItem(KEY, JSON.stringify({ v: 1, value: 'compact' }));
        const value = density({
            parse: () => {
                throw new Error('bad');
            },
        });
        expect(value()).toBe('comfortable');
    });

    it('keeps a parsed null: only undefined drops', () => {
        storage.setItem(KEY, JSON.stringify({ v: 1, value: null }));
        const value = TestBed.runInInjectionContext(() =>
            persistedSignal<string | null>(KEY, {
                initial: 'fallback',
                version: 1,
                parse: v => (v === null || typeof v === 'string' ? v : undefined),
            }),
        );
        expect(value()).toBeNull();
    });

    it('hands parse the unwrapped value, so it can validate a structured shape', () => {
        storage.setItem(KEY, JSON.stringify({ v: 3, value: { columns: ['a', 'b'] } }));
        const columns = TestBed.runInInjectionContext(() =>
            persistedSignal<string[]>(KEY, {
                initial: [],
                version: 3,
                parse: v => {
                    const cols = (v as { columns?: unknown } | null)?.columns;
                    return Array.isArray(cols) && cols.every(c => typeof c === 'string')
                        ? cols
                        : undefined;
                },
            }),
        );
        expect(columns()).toEqual(['a', 'b']);
    });
});

describe('persistedSignal — writing', () => {
    it('saves set() and update() synchronously, as versioned JSON', () => {
        const value = density({ version: 4 });
        value.set('compact');
        expect(saved()).toEqual({ v: 4, value: 'compact' });
        value.update(v => (v === 'compact' ? 'comfortable' : 'compact'));
        expect(value()).toBe('comfortable');
        expect(saved()).toEqual({ v: 4, value: 'comfortable' });
    });

    it('round-trips: a new signal on the same key reads what the last one saved', () => {
        density().set('compact');
        expect(density()()).toBe('compact');
    });

    it('does not save a write its equality calls unchanged', () => {
        const writes: string[] = [];
        const counting: LibStorage = {
            getItem: () => null,
            setItem: (_, value) => writes.push(value),
        };
        const value = density({ storage: counting });
        value.set('comfortable');
        expect(writes).toEqual([]);

        const byLength = TestBed.runInInjectionContext(() =>
            persistedSignal<string>('spec.name', {
                initial: 'abc',
                version: 1,
                parse: v => (typeof v === 'string' ? v : undefined),
                storage: counting,
                equal: (a, b) => a.length === b.length,
            }),
        );
        byLength.set('xyz');
        expect(byLength()).toBe('abc');
        expect(writes).toEqual([]);
        byLength.set('wxyz');
        expect(byLength()).toBe('wxyz');
        expect(writes).toEqual([JSON.stringify({ v: 1, value: 'wxyz' })]);
    });

    it('still applies a value that does not serialise, unsaved', () => {
        const value = TestBed.runInInjectionContext(() =>
            persistedSignal<unknown>(KEY, { initial: null, version: 1, parse: v => v }),
        );
        const cyclic: Record<string, unknown> = {};
        cyclic['self'] = cyclic;
        expect(() => value.set(cyclic)).not.toThrow();
        expect(value()).toBe(cyclic);
        expect(storage.getItem(KEY)).toBeNull();
    });

    it('never throws on a storage that throws despite the contract', () => {
        const broken: LibStorage = {
            getItem: () => {
                throw new Error('blocked');
            },
            setItem: () => {
                throw new Error('full');
            },
        };
        const value = density({ storage: broken });
        expect(value()).toBe('comfortable');
        expect(() => value.set('compact')).not.toThrow();
        expect(value()).toBe('compact');
    });
});

describe('persistedSignal — as a signal', () => {
    it('is a signal that computed() and effect() track', () => {
        const value = density();
        expect(isSignal(value)).toBe(true);
        const label = computed(() => `density: ${value()}`);
        const seen: Density[] = [];
        TestBed.runInInjectionContext(() => effect(() => seen.push(value())));
        TestBed.tick();
        value.set('compact');
        TestBed.tick();
        expect(label()).toBe('density: compact');
        expect(seen).toEqual(['comfortable', 'compact']);
    });

    it('asReadonly() follows it and cannot write', () => {
        const value = density();
        const readonly = value.asReadonly();
        value.set('compact');
        expect(readonly()).toBe('compact');
        expect('set' in readonly).toBe(false);
    });
});

describe('persistedSignal — where it reads LIB_STORAGE from', () => {
    it('throws outside an injection context without storage or injector', () => {
        expect(() => persistedSignal<Density>(KEY, DENSITY)).toThrow(/injection context/);
    });

    it('takes LIB_STORAGE from `injector` outside an injection context', () => {
        const value = persistedSignal<Density>(KEY, {
            ...DENSITY,
            injector: TestBed.inject(Injector),
        });
        value.set('compact');
        expect(saved()).toEqual({ v: 1, value: 'compact' });
    });

    it('prefers an explicit `storage` over LIB_STORAGE', () => {
        const own = new LibMemoryStorage();
        const value = runInInjectionContext(TestBed.inject(Injector), () =>
            persistedSignal<Density>(KEY, { ...DENSITY, storage: own }),
        );
        value.set('compact');
        expect(own.getItem(KEY)).not.toBeNull();
        expect(storage.getItem(KEY)).toBeNull();
    });
});

describe('persistedSignal — storage: session', () => {
    it('keeps its value in LIB_SESSION_STORAGE, not LIB_STORAGE', () => {
        density({ storage: 'session' }).set('compact');
        expect(JSON.parse(session.getItem(KEY)!)).toEqual({ v: 1, value: 'compact' });
        expect(storage.getItem(KEY)).toBeNull();
        expect(density({ storage: 'session' })()).toBe('compact');
        expect(density()()).toBe('comfortable');
    });

    it('takes LIB_SESSION_STORAGE from `injector` outside an injection context', () => {
        const value = persistedSignal<Density>(KEY, {
            ...DENSITY,
            storage: 'session',
            injector: TestBed.inject(Injector),
        });
        value.set('compact');
        expect(session.getItem(KEY)).not.toBeNull();
    });
});

/** Dismissed-notice ids, stored as the bare string an earlier build wrote. */
const DISMISSED: PersistedRawSignalOptions<string | null> = {
    initial: null,
    parse: raw => raw,
    serialize: value => value ?? undefined,
};

const dismissed = (options: Partial<PersistedRawSignalOptions<string | null>> = {}) =>
    TestBed.runInInjectionContext(() =>
        persistedRawSignal<string | null>(KEY, { ...DISMISSED, ...options }),
    );

describe('persistedRawSignal', () => {
    it('reads a value stored before it existed, in that format, unchanged', () => {
        storage.setItem(KEY, '1.2.3@2026-11-01');
        expect(dismissed()()).toBe('1.2.3@2026-11-01');
    });

    it('starts at initial, writing nothing, when nothing is stored', () => {
        expect(dismissed()()).toBeNull();
        expect(storage.getItem(KEY)).toBeNull();
    });

    it('saves set() and update() synchronously, through serialize, with no envelope', () => {
        const value = dismissed();
        value.set('a');
        expect(storage.getItem(KEY)).toBe('a');
        value.update(v => `${v}b`);
        expect(storage.getItem(KEY)).toBe('ab');
    });

    it('stores nothing for a value serialize answers undefined for, and still applies it', () => {
        storage.setItem(KEY, 'kept');
        const value = dismissed();
        value.set(null);
        expect(value()).toBeNull();
        expect(storage.getItem(KEY)).toBe('kept');
    });

    it.each([
        ['rejects (undefined)', () => undefined],
        [
            'throws',
            () => {
                throw new Error('bad');
            },
        ],
    ])('starts at initial when parse %s, leaving the stored string alone', (_, parse) => {
        storage.setItem(KEY, 'x');
        expect(dismissed({ parse })()).toBeNull();
        expect(storage.getItem(KEY)).toBe('x');
    });

    it('keeps applying a value serialize throws on, unsaved', () => {
        const value = dismissed({
            serialize: () => {
                throw new Error('bad');
            },
        });
        expect(() => value.set('a')).not.toThrow();
        expect(value()).toBe('a');
        expect(storage.getItem(KEY)).toBeNull();
    });

    it('keeps a JSON format of its own: the shape an earlier build wrote', () => {
        storage.setItem(KEY, JSON.stringify(['stdout', 'bogus']));
        const streams = TestBed.runInInjectionContext(() =>
            persistedRawSignal<readonly string[]>(KEY, {
                initial: ['stdout', 'stderr'],
                parse: raw => {
                    const parsed: unknown = JSON.parse(raw);
                    return Array.isArray(parsed)
                        ? ['stdout', 'stderr'].filter(s => parsed.includes(s))
                        : undefined;
                },
                serialize: value => JSON.stringify(value),
            }),
        );
        expect(streams()).toEqual(['stdout']);
        streams.set(['stderr']);
        expect(storage.getItem(KEY)).toBe('["stderr"]');
    });

    it('needs an injection context unless given a LibStorage or an injector', () => {
        expect(() => persistedRawSignal(KEY, DISMISSED)).toThrow(/injection context/);
        const own = new LibMemoryStorage();
        persistedRawSignal(KEY, { ...DISMISSED, storage: own }).set('a');
        expect(own.getItem(KEY)).toBe('a');
    });

    it('can keep its value for the session only', () => {
        dismissed({ storage: 'session' }).set('a');
        expect(session.getItem(KEY)).toBe('a');
        expect(storage.getItem(KEY)).toBeNull();
    });

    it('is a signal effect() tracks', () => {
        const value = dismissed();
        const seen: (string | null)[] = [];
        TestBed.runInInjectionContext(() => effect(() => seen.push(value())));
        TestBed.tick();
        value.set('a');
        TestBed.tick();
        expect(isSignal(value)).toBe(true);
        expect(seen).toEqual([null, 'a']);
    });
});

describe('persistedBooleanSignal', () => {
    const flag = (initial: boolean) =>
        TestBed.runInInjectionContext(() => persistedBooleanSignal(KEY, initial));

    it.each([
        ['true', false, true],
        ['false', true, false],
        ['yes', true, true],
        ['', false, false],
    ])('reads %j as the boolean it names, anything else as initial (%s)', (raw, initial, expected) => {
        storage.setItem(KEY, raw);
        expect(flag(initial)()).toBe(expected);
    });

    it("saves 'true'/'false', and nothing until the first change", () => {
        const value = flag(true);
        expect(storage.getItem(KEY)).toBeNull();
        value.set(false);
        expect(storage.getItem(KEY)).toBe('false');
        value.update(v => !v);
        expect(storage.getItem(KEY)).toBe('true');
    });

    it('takes the shared options: session storage', () => {
        TestBed.runInInjectionContext(() =>
            persistedBooleanSignal(KEY, false, { storage: 'session' }),
        ).set(true);
        expect(session.getItem(KEY)).toBe('true');
        expect(storage.getItem(KEY)).toBeNull();
    });
});
