import { computed, inject, Injectable, signal } from '@angular/core';
import type { Signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FeatureFlagKind, FeatureFlagsService } from '@singularity/contracts/angular';
import type { FeatureFlagSnapshotEntry } from '@singularity/contracts/angular';

export type FlagsStatus = 'idle' | 'loading' | 'ready' | 'error';

/**
 * Runtime feature flags for the signed-in user, as signals.
 *
 * Loads `GET /flags` once — every flag marked `exposure: client`, already
 * evaluated by api-time for this caller — and answers every read from that
 * snapshot. The server did the targeting (user, plan, percentage…), so the
 * values here are exactly what the API itself will act on; nothing is
 * re-evaluated in the browser. A flag left `server` (the default) is never
 * sent, so reading one here always answers the fallback: mark it `client` on
 * /admin/flags first.
 *
 * ```ts
 * private readonly flags = inject(FlagsService);
 * protected readonly betaReports = this.flags.boolean('beta.reports');
 * // template: @if (betaReports()) { … }
 * ```
 *
 * Call `load()` once the user is signed in (an app initializer or the shell
 * is the natural place), `refresh()` after anything that could change their
 * targeting, and `clear()` on sign-out. Until a load succeeds — and if it
 * fails — every read answers its fallback, so a flag outage degrades to
 * "feature off", never to a broken page. A flag of a different kind than the
 * one asked for also answers the fallback rather than a value of the wrong
 * type.
 *
 * Shared by client-time, tt-budget and pmd-online; each gets its own
 * instance (`providedIn: 'root'`) against its own API base path.
 */
@Injectable({ providedIn: 'root' })
export class FlagsService {
    private readonly api = inject(FeatureFlagsService);

    private readonly entries = signal<ReadonlyMap<string, FeatureFlagSnapshotEntry>>(new Map());
    private readonly _status = signal<FlagsStatus>('idle');
    private readonly _evaluatedAt = signal<string | null>(null);
    private inflight: Promise<void> | null = null;
    /** Bumped by `clear()`, so a load that started before it cannot land after it. */
    private generation = 0;

    /** Where the snapshot stands. `error` keeps serving the last good values (or fallbacks). */
    readonly status = this._status.asReadonly();
    /** When the server evaluated the current snapshot (ISO), or null before the first load. */
    readonly evaluatedAt = this._evaluatedAt.asReadonly();
    /** Every flag in the snapshot, by key. */
    readonly all: Signal<ReadonlyMap<string, FeatureFlagSnapshotEntry>> = this.entries.asReadonly();

    /** Loads the snapshot if it has not been loaded; concurrent calls share one request. Never rejects. */
    load(): Promise<void> {
        if (this._status() === 'ready') return Promise.resolve();
        return this.fetch();
    }

    /** Re-fetches even when loaded — after sign-in, a plan change, or a long-lived tab. Never rejects. */
    refresh(): Promise<void> {
        return this.fetch();
    }

    /** Forgets the snapshot (sign-out); reads answer their fallbacks until the next load. */
    clear(): void {
        this.generation += 1;
        this.inflight = null;
        this.entries.set(new Map());
        this._evaluatedAt.set(null);
        this._status.set('idle');
    }

    boolean(key: string, fallback = false): Signal<boolean> {
        return this.read(key, FeatureFlagKind.Boolean, fallback, v => typeof v === 'boolean');
    }

    /** `boolean(key)` with an off fallback — the common "is this on for me" read. */
    isEnabled(key: string): Signal<boolean> {
        return this.boolean(key, false);
    }

    string(key: string, fallback: string): Signal<string> {
        return this.read(key, FeatureFlagKind.String, fallback, v => typeof v === 'string');
    }

    number(key: string, fallback: number): Signal<number> {
        return this.read(key, FeatureFlagKind.Number, fallback, v => typeof v === 'number' && Number.isFinite(v));
    }

    /** A `json` flag. The shape is the caller's claim; only object-or-array is checked. */
    json<T extends object>(key: string, fallback: T): Signal<T> {
        return this.read(key, FeatureFlagKind.Json, fallback, v => typeof v === 'object' && v !== null);
    }

    private read<T>(
        key: string,
        kind: FeatureFlagKind,
        fallback: T,
        fits: (value: unknown) => boolean,
    ): Signal<T> {
        return computed(() => {
            const entry = this.entries().get(key);
            return entry?.kind === kind && fits(entry.value) ? (entry.value as T) : fallback;
        });
    }

    private fetch(): Promise<void> {
        if (this.inflight) return this.inflight;
        const generation = this.generation;
        this._status.set('loading');
        const request = firstValueFrom(this.api.getFeatureFlags())
            .then(response => {
                if (generation !== this.generation) return;
                this.entries.set(new Map(response.flags.map(flag => [flag.key, flag])));
                this._evaluatedAt.set(response.evaluated_at);
                this._status.set('ready');
            })
            .catch(() => {
                if (generation !== this.generation) return;
                this._status.set('error');
            })
            .finally(() => {
                if (this.inflight === request) this.inflight = null;
            });
        this.inflight = request;
        return request;
    }
}
