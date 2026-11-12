import { TestBed } from '@angular/core/testing';
import {
    API_AVAILABILITY_CONFIG,
    API_CONTRACTS_MISMATCH_REPORTER,
    apiAvailabilityInterceptor,
    ApiAvailabilityService,
    classifyApiFailure,
    CONNECTION_HEALTH_CONFIG,
    CONNECTION_QUALITY_CONFIG,
    connectionHealthInterceptor,
    ConnectionHealthService,
    DEFAULT_CHUNK_RETRY_DELAYS_MS,
    DEFAULT_CONNECTION_HEALTH_THRESHOLDS,
    isChunkLoadError,
    isChunkLoadFailure,
    judgeConnection,
    LIB_SESSION_STORAGE,
    LIB_STORAGE,
    LibMemoryStorage,
    loadChunkWithRetry,
    median,
    outcomeForStatus,
    persistedBooleanSignal,
    persistedRawSignal,
    persistedSignal,
    provideApiAvailability,
    provideChunkLoadRecovery,
    provideConnectionHealth,
    recentSamples,
    safeLocalStorage,
    safeSessionStorage,
    tracksApiLatency,
    withChunkLoadRetry,
} from '@singularity/ngx-utils';
import { describe, expect, it } from 'vitest';
import * as moved from './ngx-utils-reexports';
import { LibUiScaleMemoryStorage } from './services/ui-scale/lib-ui-scale.service';
import { LibGamepadBindingsMemoryStorage } from './services/gamepad/remap/lib-gamepad-bindings.service';

/**
 * Audit LIB-14 moved storage and the networking services to ngx-utils and
 * left ngx-ui's old names as re-exports for one release. A re-export that
 * were a copy would split DI: the banner here would inject one
 * ApiAvailabilityService and the app's interceptor another, and a banner
 * would never show. So each must be ngx-utils's own binding.
 */
/**
 * ngx-utils's own bindings, by name. Named imports, not `import * as`: a
 * namespace import would bundle the whole ngx-utils barrel into these specs,
 * and with it peers of ngx-utils (the translation HTTP loader, PostHog,
 * Sentry) that ngx-ui neither needs nor installs.
 */
const utils: Record<string, unknown> = {
    API_AVAILABILITY_CONFIG,
    API_CONTRACTS_MISMATCH_REPORTER,
    apiAvailabilityInterceptor,
    ApiAvailabilityService,
    classifyApiFailure,
    CONNECTION_HEALTH_CONFIG,
    CONNECTION_QUALITY_CONFIG,
    connectionHealthInterceptor,
    ConnectionHealthService,
    DEFAULT_CHUNK_RETRY_DELAYS_MS,
    DEFAULT_CONNECTION_HEALTH_THRESHOLDS,
    isChunkLoadError,
    isChunkLoadFailure,
    judgeConnection,
    LIB_SESSION_STORAGE,
    LIB_STORAGE,
    LibMemoryStorage,
    loadChunkWithRetry,
    median,
    outcomeForStatus,
    persistedBooleanSignal,
    persistedRawSignal,
    persistedSignal,
    provideApiAvailability,
    provideChunkLoadRecovery,
    provideConnectionHealth,
    recentSamples,
    safeLocalStorage,
    safeSessionStorage,
    tracksApiLatency,
    withChunkLoadRetry,
};

describe('ngx-ui re-exports of ngx-utils (audit LIB-14)', () => {
    const names = Object.keys(moved);

    it('re-exports exactly the surface ngx-ui had before the move', () => {
        expect(names.sort()).toEqual(
            [
                'API_AVAILABILITY_CONFIG',
                'API_CONTRACTS_MISMATCH_REPORTER',
                'LIB_SESSION_STORAGE',
                'persistedBooleanSignal',
                'persistedRawSignal',
                'safeSessionStorage',
                'ApiAvailabilityService',
                'CONNECTION_HEALTH_CONFIG',
                'CONNECTION_QUALITY_CONFIG',
                'ConnectionHealthService',
                'DEFAULT_CHUNK_RETRY_DELAYS_MS',
                'DEFAULT_CONNECTION_HEALTH_THRESHOLDS',
                'LIB_STORAGE',
                'LibMemoryStorage',
                'apiAvailabilityInterceptor',
                'classifyApiFailure',
                'connectionHealthInterceptor',
                'isChunkLoadError',
                'isChunkLoadFailure',
                'judgeConnection',
                'loadChunkWithRetry',
                'median',
                'outcomeForStatus',
                'persistedSignal',
                'provideApiAvailability',
                'provideChunkLoadRecovery',
                'provideConnectionHealth',
                'recentSamples',
                'safeLocalStorage',
                'tracksApiLatency',
                'withChunkLoadRetry',
            ].sort(),
        );
    });

    it.each(Object.keys(moved))('%s is ngx-utils’s own binding, not a copy', name => {
        expect(utils[name]).toBeDefined();
        expect(moved[name as keyof typeof moved]).toBe(utils[name]);
    });

    it('injects one service and one token whichever lib the name came from', () => {
        TestBed.configureTestingModule({
            providers: [{ provide: LIB_STORAGE, useClass: LibMemoryStorage }],
        });
        expect(TestBed.inject(moved.ApiAvailabilityService)).toBe(TestBed.inject(ApiAvailabilityService));
        expect(TestBed.inject(moved.LIB_STORAGE)).toBeInstanceOf(LibMemoryStorage);
    });

    it('keeps both deprecated per-service memory storages as ngx-utils’s LibMemoryStorage', () => {
        expect(LibUiScaleMemoryStorage).toBe(LibMemoryStorage);
        expect(LibGamepadBindingsMemoryStorage).toBe(LibMemoryStorage);
        expect(new LibUiScaleMemoryStorage()).toBeInstanceOf(LibMemoryStorage);
    });
});
