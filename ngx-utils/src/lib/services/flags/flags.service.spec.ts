import { TestBed } from '@angular/core/testing';
import { FeatureFlagKind, FeatureFlagsService } from '@singularity/contracts/angular';
import type { FeatureFlagsResponse } from '@singularity/contracts/angular';
import { Subject, of, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FlagsService } from './flags.service';

const SNAPSHOT: FeatureFlagsResponse = {
    evaluated_at: '2026-09-24T10:00:00.000Z',
    flags: [
        { key: 'beta.reports', kind: FeatureFlagKind.Boolean, value: true },
        { key: 'copy.banner', kind: FeatureFlagKind.String, value: 'hello' },
        { key: 'limits.rows', kind: FeatureFlagKind.Number, value: 50 },
        { key: 'layout', kind: FeatureFlagKind.Json, value: { columns: 2 } },
    ],
};

describe('FlagsService', () => {
    let getFeatureFlags: ReturnType<typeof vi.fn<() => Observable<FeatureFlagsResponse>>>;
    let flags: FlagsService;

    beforeEach(() => {
        getFeatureFlags = vi.fn<() => Observable<FeatureFlagsResponse>>(() => of(SNAPSHOT));
        TestBed.configureTestingModule({
            providers: [{ provide: FeatureFlagsService, useValue: { getFeatureFlags } }],
        });
        flags = TestBed.inject(FlagsService);
    });

    it('answers fallbacks until loaded, then the server-evaluated values', async () => {
        const beta = flags.boolean('beta.reports');
        const banner = flags.string('copy.banner', 'default copy');
        expect(beta()).toBe(false);
        expect(banner()).toBe('default copy');
        expect(flags.status()).toBe('idle');

        await flags.load();

        expect(flags.status()).toBe('ready');
        expect(beta()).toBe(true);
        expect(banner()).toBe('hello');
        expect(flags.number('limits.rows', 10)()).toBe(50);
        expect(flags.json('layout', { columns: 1 })()).toEqual({ columns: 2 });
        expect(flags.evaluatedAt()).toBe(SNAPSHOT.evaluated_at);
    });

    it('loads once however many times load() is called, concurrently or after', async () => {
        await Promise.all([flags.load(), flags.load(), flags.load()]);
        await flags.load();
        expect(getFeatureFlags).toHaveBeenCalledTimes(1);
    });

    it('re-fetches on refresh()', async () => {
        await flags.load();
        getFeatureFlags.mockReturnValue(
            of({ ...SNAPSHOT, flags: [{ key: 'beta.reports', kind: FeatureFlagKind.Boolean, value: false }] }),
        );
        await flags.refresh();
        expect(getFeatureFlags).toHaveBeenCalledTimes(2);
        expect(flags.isEnabled('beta.reports')()).toBe(false);
    });

    it('answers the fallback for an unknown key or a flag of another kind', async () => {
        await flags.load();
        expect(flags.boolean('no.such.flag', true)()).toBe(true);
        // copy.banner is a string flag: asking for a boolean must not coerce 'hello' to true.
        expect(flags.boolean('copy.banner')()).toBe(false);
        expect(flags.number('beta.reports', 7)()).toBe(7);
    });

    it('degrades to fallbacks, without rejecting, when the request fails', async () => {
        getFeatureFlags.mockReturnValue(throwError(() => new Error('offline')));
        await expect(flags.load()).resolves.toBeUndefined();
        expect(flags.status()).toBe('error');
        expect(flags.isEnabled('beta.reports')()).toBe(false);
    });

    it('forgets everything on clear(), and ignores a load that was in flight', async () => {
        await flags.load();
        const pending = new Subject<FeatureFlagsResponse>();
        getFeatureFlags.mockReturnValue(pending);
        const refreshing = flags.refresh();

        flags.clear();
        pending.next(SNAPSHOT);
        pending.complete();
        await refreshing;

        expect(flags.status()).toBe('idle');
        expect(flags.isEnabled('beta.reports')()).toBe(false);
        expect(flags.all().size).toBe(0);
    });
});
