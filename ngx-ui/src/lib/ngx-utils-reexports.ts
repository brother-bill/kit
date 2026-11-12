/**
 * Moved to `@singularity/ngx-utils` (audit LIB-14), re-exported here for one
 * release so a consumer outside this repository keeps building. Each name is
 * the same binding as ngx-utils's, so a service injected under either import
 * is one instance and a token provided under either is found by both.
 *
 * The rule the libraries follow: ngx-ui holds what renders or styles;
 * ngx-utils holds everything else, browser APIs included. These have no UI;
 * the banners that show them (LibApiAvailabilityBannerComponent,
 * LibConnectionHealthBannerComponent, LibPageLoadErrorComponent) stay here.
 *
 * Import them from `@singularity/ngx-utils`. This file goes in the release
 * after next; it is exactly the surface ngx-ui exported before the move, no
 * more (ConnectionQualityService and ChunkLoadRecoveryService were never
 * public here, so they are not added).
 */

/** @deprecated Import from `@singularity/ngx-utils` (audit LIB-14). */
export {
    /** @deprecated Import from `@singularity/ngx-utils`. */
    LIB_STORAGE,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    LIB_SESSION_STORAGE,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    LibMemoryStorage,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    safeLocalStorage,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    safeSessionStorage,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    persistedSignal,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    persistedRawSignal,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    persistedBooleanSignal,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    API_AVAILABILITY_CONFIG,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    API_CONTRACTS_MISMATCH_REPORTER,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    ApiAvailabilityService,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    apiAvailabilityInterceptor,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    classifyApiFailure,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    provideApiAvailability,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    tracksApiLatency,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    CONNECTION_QUALITY_CONFIG,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    DEFAULT_CHUNK_RETRY_DELAYS_MS,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    isChunkLoadError,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    loadChunkWithRetry,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    withChunkLoadRetry,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    provideChunkLoadRecovery,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    DEFAULT_CONNECTION_HEALTH_THRESHOLDS,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    judgeConnection,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    median,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    outcomeForStatus,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    recentSamples,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    CONNECTION_HEALTH_CONFIG,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    ConnectionHealthService,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    connectionHealthInterceptor,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    isChunkLoadFailure,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    provideConnectionHealth,
} from '@singularity/ngx-utils';

/** @deprecated Import from `@singularity/ngx-utils` (audit LIB-14). */
export type {
    /** @deprecated Import from `@singularity/ngx-utils`. */
    LibStorage,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    PersistedSignalOptions,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    PersistedRawSignalOptions,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    PersistedSignalStorage,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    ApiAvailabilityConfig,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    ApiAvailabilityState,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    ApiFailureKind,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    ApiContractsMismatch,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    ConnectionQualityConfig,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    ConnectionOutcome,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    ConnectionOperation,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    ChunkRetryOptions,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    ConnectionHealthState,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    ConnectionSampleOutcome,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    ConnectionSample,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    ConnectionHealthThresholds,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    ConnectionHealthConfig,
    /** @deprecated Import from `@singularity/ngx-utils`. */
    ConnectionTicket,
} from '@singularity/ngx-utils';
