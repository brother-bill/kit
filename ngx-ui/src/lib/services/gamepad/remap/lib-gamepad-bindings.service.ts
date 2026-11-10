import {
    DestroyRef,
    Injectable,
    InjectionToken,
    PLATFORM_ID,
    computed,
    inject,
    makeEnvironmentProviders,
    signal,
    type EnvironmentProviders,
    type Provider,
    type Signal,
    type Type,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { LIB_STORAGE, LibMemoryStorage, type LibStorage } from '../../../storage/lib-storage';
import { LibGamepadService } from '../lib-gamepad.service';
import type {
    LibGamepadActionMapping,
    LibGamepadInput,
    LibGamepadStickDirection,
} from '../lib-gamepad.types';
import { LibGamepadInputDevice } from '../lib-gamepad.types';

/** Where the overrides are saved unless `storageKey` says otherwise. Give each app its own. */
export const LIB_GAMEPAD_BINDINGS_STORAGE_KEY = 'lib-gamepad-bindings';

/** The saved shape's version. A saved value of any other version is dropped. */
export const LIB_GAMEPAD_BINDINGS_VERSION = 1;

/**
 * The storage the service saves the overrides through: a
 * {@link LibStorage}, by the name this service has always used.
 */
export type LibGamepadBindingsStorage = LibStorage;

/**
 * Overrides the storage for this service alone; unset, the service uses
 * {@link LIB_STORAGE} (the document's `localStorage`, never throwing).
 */
export const LIB_GAMEPAD_BINDINGS_STORAGE = new InjectionToken<LibGamepadBindingsStorage>(
    'LIB_GAMEPAD_BINDINGS_STORAGE',
);

/** @deprecated Use {@link LibMemoryStorage}: the same class, under its shared name. */
export const LibGamepadBindingsMemoryStorage = LibMemoryStorage;
/** @deprecated Use {@link LibMemoryStorage}: the same class, under its shared name. */
export type LibGamepadBindingsMemoryStorage = LibMemoryStorage;

export interface LibGamepadBindingsOptions {
    /** Every remappable action's shipped bindings. An action not listed here cannot be remapped. */
    defaults: Readonly<Record<string, LibGamepadActionMapping>>;
    /**
     * Actions that are live at the same time, so may not share an input
     * (pmd-online's `INPUT_ACTION_GROUPS`). An action may sit in several.
     * Unset, every action is live alongside every other.
     */
    groups?: readonly (readonly string[])[];
    /** The storage key for the overrides. Default {@link LIB_GAMEPAD_BINDINGS_STORAGE_KEY}. */
    storageKey?: string;
    /**
     * Where the overrides live: an instance, or a class the injector
     * constructs. Default: {@link LIB_STORAGE}. Pass
     * {@link LibMemoryStorage} in specs and stories.
     */
    storage?: LibGamepadBindingsStorage | Type<LibGamepadBindingsStorage>;
    /**
     * Whether a remap or reset re-registers the action with
     * `LibGamepadService` when it is live there. Default true. False for an
     * app that dispatches these actions itself and registers core actions
     * under the same names with mappings of its own (pmd-online registers
     * some pad-only, and handles their keys in its own listener): pushing
     * the whole mapping there would make the core fire them on a key too.
     * `register()` still registers on request.
     */
    syncCore?: boolean;
}

interface LibGamepadBindingsConfig {
    defaults: Readonly<Record<string, LibGamepadActionMapping>>;
    groups: readonly (readonly string[])[] | null;
    storageKey: string;
    syncCore: boolean;
}

const LIB_GAMEPAD_BINDINGS_CONFIG = new InjectionToken<LibGamepadBindingsConfig>(
    'LIB_GAMEPAD_BINDINGS_CONFIG',
);

/**
 * The player's own bindings for one action, one device at a time: a side
 * that is set replaces that device's defaults whole; an unset side keeps
 * them. An empty side is the action deliberately left unbound there.
 */
export interface LibGamepadBindingOverride {
    keyboard?: readonly string[];
    gamepad?: {
        readonly buttons: readonly number[];
        readonly stick: readonly LibGamepadStickDirection[];
    };
}

/** Another action that already answers to an input (`findConflicts`, `bind`). */
export interface LibGamepadBindingConflict {
    action: string;
    input: LibGamepadInput;
}

export interface LibGamepadBindResult {
    /** The actions that answered to the input. Under `swap`, they no longer do. */
    conflicts: readonly LibGamepadBindingConflict[];
    /** Whether the conflicts were resolved by swapping. */
    swapped: boolean;
}

export interface LibGamepadCaptureOptions {
    /** Which device's input to take: a key, or a pad button or stick direction. Unset, either. */
    device?: LibGamepadInputDevice;
    /** Aborting cancels the capture (a Cancel button), as Esc does. */
    signal?: AbortSignal;
    /** How long a fresh press is ignored after capture opens. Default `LIB_GAMEPAD_CONFIG.confirmGraceMs`. */
    graceMs?: number;
}

/** The saved value: only the actions the player changed. */
interface StoredBindings {
    v: number;
    actions: Record<
        string,
        { keyboard?: string[]; gamepad?: { buttons: number[]; stick: LibGamepadStickDirection[] } }
    >;
}

const STICK_DIRECTIONS: ReadonlySet<string> = new Set(
    ['left', 'right'].flatMap(stick =>
        ['up', 'down', 'left', 'right'].map(dir => `${stick}-${dir}`),
    ),
);

const NO_OVERRIDE: LibGamepadBindingOverride = {};

/**
 * Remappable bindings, layered over `LibGamepadService`: the app declares
 * each action's defaults (`provideLibGamepadBindings`), the player overrides
 * them a device at a time, and the overrides are saved. Lifted from
 * pmd-online, whose `InputBindingsService` now keeps its bindings here
 * (with `set`, `syncCore: false` and its own storage key).
 *
 * **Bindings reach the core service through `registerAction`.** The service
 * decides an action's mapping, never whether it is live: `register()` makes
 * actions live with their current mapping, and a remap or reset re-registers
 * an action only if it is registered at that moment. So `bindings`,
 * `<lib-game-glyph>` and anything else reading the core's map update at once,
 * and a surface that registers its actions only while it is open keeps
 * doing so (`LibGamepadService.unregisterAction` takes it down).
 *
 * **Capture** (`captureNext`) takes the next press for a remap screen; the
 * app then checks it (`findConflicts`) and saves it (`bind`). A conflict is
 * resolved by swapping: the other action takes what this one gave up.
 *
 * No UI: an app builds its remap screen with this and `<lib-game-glyph>`.
 */
@Injectable({ providedIn: 'root' })
export class LibGamepadBindingsService {
    private readonly gamepad = inject(LibGamepadService);
    private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
    private readonly config: LibGamepadBindingsConfig = inject(LIB_GAMEPAD_BINDINGS_CONFIG, {
        optional: true,
    }) ?? {
        defaults: {},
        groups: null,
        storageKey: LIB_GAMEPAD_BINDINGS_STORAGE_KEY,
        syncCore: true,
    };

    /** Every declared action, in declaration order. */
    readonly actions: readonly string[] = Object.keys(this.config.defaults);

    private readonly storage = this.resolveStorage();
    private readonly overridesState = signal<ReadonlyMap<string, LibGamepadBindingOverride>>(
        this.restore(),
    );
    /** Ends the open capture with this result. */
    private endCapture: ((input: LibGamepadInput | null) => void) | null = null;

    /** The player's overrides, by action (only the actions they changed). */
    readonly overrides: Signal<ReadonlyMap<string, LibGamepadBindingOverride>> =
        this.overridesState.asReadonly();

    /** Every declared action's mapping: its defaults, with the player's overrides on top. */
    readonly bindings: Signal<ReadonlyMap<string, Readonly<LibGamepadActionMapping>>> = computed(
        () => {
            const overrides = this.overridesState();
            const map = new Map<string, LibGamepadActionMapping>();
            for (const action of this.actions) {
                map.set(
                    action,
                    layer(this.config.defaults[action], overrides.get(action) ?? NO_OVERRIDE),
                );
            }
            return map;
        },
    );

    /** True while any action differs from its defaults. */
    readonly customized: Signal<boolean> = computed(() => this.overridesState().size > 0);

    constructor() {
        inject(DestroyRef).onDestroy(() => this.endCapture?.(null));
        // Actions registered before the service existed take their overrides now.
        this.apply([...this.overridesState().keys()]);
    }

    /** An action's current mapping, or undefined for an action that was never declared. */
    binding(action: string): Readonly<LibGamepadActionMapping> | undefined {
        return this.bindings().get(action);
    }

    /**
     * Register these actions with `LibGamepadService` under their current
     * mapping (every declared action when omitted), making them live. Remaps
     * then follow them there until they are unregistered.
     */
    register(...actions: string[]): void {
        for (const action of actions.length > 0 ? actions : this.actions) {
            const mapping = this.require(action);
            this.gamepad.registerAction(action, mapping);
        }
    }

    /**
     * The actions that already answer to `input` and are live alongside
     * `action` (in a group with it), so binding it would make one press do
     * two things. An overlap the defaults already have between the same two
     * actions is not a conflict: putting it back must not be refused.
     */
    findConflicts(action: string, input: LibGamepadInput): LibGamepadBindingConflict[] {
        this.require(action);
        input = normalize(input);
        const bindings = this.bindings();
        const shippedHere = hasInput(this.config.defaults[action], input);
        const conflicts: LibGamepadBindingConflict[] = [];
        for (const other of this.actions) {
            if (other === action || !this.liveTogether(action, other)) continue;
            if (!hasInput(bindings.get(other)!, input)) continue;
            if (shippedHere && hasInput(this.config.defaults[other], input)) continue;
            conflicts.push({ action: other, input });
        }
        return conflicts;
    }

    /**
     * Bind `input` to `action`, replacing the action's bindings on that
     * input's device (a key replaces its keys; a button or stick direction
     * its pad bindings). Saved at once, and re-registered if live.
     *
     * Conflicts (`findConflicts`) are resolved by swapping unless `swap` is
     * false: the first conflicting action takes, in the input's place, what
     * this action gave up on that device; any other just loses the input.
     * With `swap: false` the overlap stays, and is only reported.
     */
    bind(
        action: string,
        bound: LibGamepadInput,
        { swap = true }: { swap?: boolean } = {},
    ): LibGamepadBindResult {
        const input = normalize(bound);
        const before = this.require(action);
        const device = deviceOf(input);
        const conflicts = this.findConflicts(action, input);
        const changes = new Map<string, LibGamepadActionMapping>([
            [action, withSide(before, device, [input])],
        ]);

        if (swap) {
            const givenUp = sideOf(before, device).filter(i => !sameInput(i, input));
            conflicts.forEach((conflict, index) => {
                const other = this.binding(conflict.action)!;
                const side = sideOf(other, device);
                // The first takes what this action gave up (once each); the rest just lose the input.
                const taken = index === 0 ? givenUp : [];
                const kept = side.filter(i => !taken.some(t => sameInput(t, i)));
                const next = kept.flatMap(i => (sameInput(i, input) ? taken : [i]));
                changes.set(conflict.action, withSide(other, device, next));
            });
        }

        this.overridesState.update(current => {
            const next = new Map(current);
            for (const [changed, mapping] of changes) {
                const override = diff(this.config.defaults[changed], mapping);
                if (override) next.set(changed, override);
                else next.delete(changed);
            }
            return next;
        });
        this.persist();
        this.apply([...changes.keys()]);
        return { conflicts, swapped: swap && conflicts.length > 0 };
    }

    /**
     * Replace an action's bindings outright on the devices `override` sets
     * (a side left unset keeps what it has; an empty side unbinds it). No
     * conflict handling: a remap screen that refuses a clash rather than
     * swapping checks `findConflicts` first. Saved at once, and
     * re-registered if live.
     */
    set(action: string, override: LibGamepadBindingOverride): void {
        const current = this.require(action);
        const next = layer(current, toOverride({
            ...(override.keyboard && { keyboard: [...override.keyboard] }),
            ...(override.gamepad && {
                gamepad: { buttons: [...override.gamepad.buttons], stick: [...override.gamepad.stick] },
            }),
        }));
        const changed = diff(this.config.defaults[action], next);
        this.overridesState.update(map => {
            const updated = new Map(map);
            if (changed) updated.set(action, changed);
            else updated.delete(action);
            return updated;
        });
        this.persist();
        this.apply([action]);
    }

    /** Back to the defaults: one action, or every action when omitted. Saved, and re-registered if live. */
    reset(action?: string): void {
        if (action !== undefined) this.require(action);
        const changed = action === undefined ? [...this.overridesState().keys()] : [action];
        this.overridesState.update(current => {
            if (action === undefined) return new Map();
            const next = new Map(current);
            next.delete(action);
            return next;
        });
        this.persist();
        this.apply(changed);
    }

    /**
     * The next key, pad button or stick direction pressed, for a remap
     * screen: `device` narrows it to one device's inputs. The press is
     * swallowed, so it fires no action, and neither does its release.
     *
     * Resolves null when cancelled: by Esc (never captured, on any device),
     * by Tab (which still moves focus, so capture is no keyboard trap), by
     * `signal`, by another `captureNext`, or on the server. As with the
     * confirm grace, an input held when capture opens, or pressed within
     * `graceMs` of it, is not captured, so the press that opened capture
     * cannot be the one it takes. A press on the other device is swallowed
     * and ignored.
     */
    captureNext({
        device,
        signal,
        graceMs,
    }: LibGamepadCaptureOptions = {}): Promise<LibGamepadInput | null> {
        this.endCapture?.(null);
        if (!this.isBrowser || signal?.aborted) return Promise.resolve(null);

        return new Promise(resolve => {
            const end = (input: LibGamepadInput | null) => {
                if (this.endCapture !== end) return;
                this.endCapture = null;
                release();
                signal?.removeEventListener('abort', onAbort);
                resolve(input);
            };
            const onAbort = () => end(null);
            this.endCapture = end;
            signal?.addEventListener('abort', onAbort);
            const release: () => void = this.gamepad.interceptPresses(
                input => {
                    if (input.kind === 'key' && input.key === 'tab') {
                        end(null);
                        return false;
                    }
                    if (input.kind === 'key' && input.key === 'escape') end(null);
                    else if (device === undefined || deviceOf(input) === device) end(input);
                    return true;
                },
                graceMs === undefined ? {} : { graceMs },
            );
        });
    }

    private require(action: string): LibGamepadActionMapping {
        const mapping = this.binding(action);
        if (!mapping)
            throw new Error(`LibGamepadBindingsService: "${action}" has no declared defaults`);
        return mapping;
    }

    private liveTogether(a: string, b: string): boolean {
        const groups = this.config.groups;
        return groups === null || groups.some(group => group.includes(a) && group.includes(b));
    }

    /** Re-register those of `actions` that are live, so the core service sees their new mapping. */
    private apply(actions: readonly string[]): void {
        // Reading the core's map starts it; with nothing to apply, leave it be.
        if (actions.length === 0 || !this.config.syncCore) return;
        const live = this.gamepad.bindings();
        for (const action of actions) {
            const mapping = this.binding(action);
            if (mapping && live.has(action)) this.gamepad.registerAction(action, mapping);
        }
    }

    private resolveStorage(): LibGamepadBindingsStorage {
        return inject(LIB_GAMEPAD_BINDINGS_STORAGE, { optional: true }) ?? inject(LIB_STORAGE);
    }

    /**
     * The saved overrides. Another version, or a value that does not parse,
     * is dropped whole; an unknown action is dropped, and so is a side that
     * is not wholly valid (it falls back to the defaults rather than to the
     * half that parsed). An empty side is kept: that is a deliberate unbind.
     */
    private restore(): ReadonlyMap<string, LibGamepadBindingOverride> {
        const overrides = new Map<string, LibGamepadBindingOverride>();
        let stored: unknown;
        try {
            const raw = this.storage.getItem(this.config.storageKey);
            if (!raw) return overrides;
            stored = JSON.parse(raw);
        } catch {
            return overrides;
        }
        if (
            !isRecord(stored) ||
            stored['v'] !== LIB_GAMEPAD_BINDINGS_VERSION ||
            !isRecord(stored['actions'])
        ) {
            return overrides;
        }
        const actions = stored['actions'];
        for (const action of this.actions) {
            const entry = actions[action];
            if (!isRecord(entry)) continue;
            const read: LibGamepadActionMapping = {};
            if (isStringArray(entry['keyboard'])) read.keyboard = entry['keyboard'];
            const pad = entry['gamepad'];
            if (isRecord(pad)) {
                const buttons = pad['buttons'] ?? [];
                const stick = pad['stick'] ?? [];
                if (isButtonArray(buttons) && isStickArray(stick))
                    read.gamepad = { buttons, stick };
            }
            const defaults = this.config.defaults[action];
            const override = diff(defaults, layer(defaults, toOverride(read)));
            if (override) overrides.set(action, override);
        }
        return overrides;
    }

    private persist(): void {
        const stored: StoredBindings = { v: LIB_GAMEPAD_BINDINGS_VERSION, actions: {} };
        for (const [action, override] of this.overridesState()) {
            stored.actions[action] = {
                ...(override.keyboard && { keyboard: [...override.keyboard] }),
                ...(override.gamepad && {
                    gamepad: {
                        buttons: [...override.gamepad.buttons],
                        stick: [...override.gamepad.stick],
                    },
                }),
            };
        }
        try {
            this.storage.setItem(this.config.storageKey, JSON.stringify(stored));
        } catch {
            /* storage full or unavailable: the remap still applies this session */
        }
    }
}

/**
 * Declare the remappable actions' defaults, and where the player's overrides
 * are saved.
 *
 * ```ts
 * providers: [
 *     provideLibGamepadBindings({
 *         defaults: { jump: { keyboard: ['space'], gamepad: { buttons: [LibGamepadButton.A] } } },
 *         storageKey: 'my-game:bindings',
 *     }),
 * ]
 * ```
 */
export function provideLibGamepadBindings(
    options: LibGamepadBindingsOptions,
): EnvironmentProviders {
    const providers: Provider[] = [
        {
            provide: LIB_GAMEPAD_BINDINGS_CONFIG,
            useValue: {
                defaults: options.defaults,
                groups: options.groups ?? null,
                storageKey: options.storageKey ?? LIB_GAMEPAD_BINDINGS_STORAGE_KEY,
                syncCore: options.syncCore ?? true,
            } satisfies LibGamepadBindingsConfig,
        },
    ];
    if (options.storage) {
        providers.push(
            typeof options.storage === 'function'
                ? { provide: LIB_GAMEPAD_BINDINGS_STORAGE, useClass: options.storage }
                : { provide: LIB_GAMEPAD_BINDINGS_STORAGE, useValue: options.storage },
        );
    }
    return makeEnvironmentProviders(providers);
}

/** Keys as the core service matches them: lower-cased. */
function normalize(input: LibGamepadInput): LibGamepadInput {
    return input.kind === 'key' ? { kind: 'key', key: input.key.toLowerCase() } : input;
}

function deviceOf(input: LibGamepadInput): LibGamepadInputDevice {
    return input.kind === 'key' ? LibGamepadInputDevice.KEYBOARD : LibGamepadInputDevice.GAMEPAD;
}

function sameInput(a: LibGamepadInput, b: LibGamepadInput): boolean {
    if (a.kind === 'key') return b.kind === 'key' && a.key === b.key;
    if (a.kind === 'button') return b.kind === 'button' && a.button === b.button;
    return b.kind === 'stick' && a.stick === b.stick;
}

function hasInput(mapping: LibGamepadActionMapping, input: LibGamepadInput): boolean {
    return sideOf(mapping, deviceOf(input)).some(i => sameInput(i, input));
}

/** One device's bindings as inputs: keys, or pad buttons then stick directions. */
function sideOf(
    mapping: LibGamepadActionMapping,
    device: LibGamepadInputDevice,
): LibGamepadInput[] {
    if (device === LibGamepadInputDevice.KEYBOARD) {
        return (mapping.keyboard ?? []).map(key => ({ kind: 'key', key: key.toLowerCase() }));
    }
    return [
        ...(mapping.gamepad?.buttons ?? []).map(
            (button): LibGamepadInput => ({ kind: 'button', button }),
        ),
        ...(mapping.gamepad?.stick ?? []).map(
            (stick): LibGamepadInput => ({ kind: 'stick', stick }),
        ),
    ];
}

function withSide(
    mapping: LibGamepadActionMapping,
    device: LibGamepadInputDevice,
    inputs: readonly LibGamepadInput[],
): LibGamepadActionMapping {
    if (device === LibGamepadInputDevice.KEYBOARD) {
        return { ...mapping, keyboard: inputs.flatMap(i => (i.kind === 'key' ? [i.key] : [])) };
    }
    return {
        ...mapping,
        gamepad: {
            buttons: inputs.flatMap(i => (i.kind === 'button' ? [i.button] : [])),
            stick: inputs.flatMap(i => (i.kind === 'stick' ? [i.stick] : [])),
        },
    };
}

function toOverride(mapping: LibGamepadActionMapping): LibGamepadBindingOverride {
    const override: LibGamepadBindingOverride = {};
    if (mapping.keyboard) override.keyboard = mapping.keyboard.map(k => k.toLowerCase());
    if (mapping.gamepad) {
        override.gamepad = {
            buttons: [...(mapping.gamepad.buttons ?? [])],
            stick: [...(mapping.gamepad.stick ?? [])],
        };
    }
    return override;
}

/** The defaults with the overridden sides replaced; `repeat` is always the default's. */
function layer(
    defaults: LibGamepadActionMapping,
    override: LibGamepadBindingOverride,
): LibGamepadActionMapping {
    const mapping: LibGamepadActionMapping = { ...defaults };
    if (override.keyboard) mapping.keyboard = [...override.keyboard];
    if (override.gamepad)
        mapping.gamepad = {
            buttons: [...override.gamepad.buttons],
            stick: [...override.gamepad.stick],
        };
    return mapping;
}

/** The sides of `mapping` that differ from `defaults`, or null when none do. */
function diff(
    defaults: LibGamepadActionMapping,
    mapping: LibGamepadActionMapping,
): LibGamepadBindingOverride | null {
    const override: LibGamepadBindingOverride = {};
    for (const device of [LibGamepadInputDevice.KEYBOARD, LibGamepadInputDevice.GAMEPAD]) {
        const mine = sideOf(mapping, device);
        const stock = sideOf(defaults, device);
        if (mine.length === stock.length && mine.every((input, i) => sameInput(input, stock[i])))
            continue;
        Object.assign(override, toOverride(withSide({}, device, mine)));
    }
    return override.keyboard || override.gamepad ? override : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
    return Array.isArray(value) && value.every(v => typeof v === 'string' && v.length > 0);
}

function isButtonArray(value: unknown): value is number[] {
    return Array.isArray(value) && value.every(v => Number.isInteger(v) && (v as number) >= 0);
}

function isStickArray(value: unknown): value is LibGamepadStickDirection[] {
    return (
        Array.isArray(value) && value.every(v => typeof v === 'string' && STICK_DIRECTIONS.has(v))
    );
}
