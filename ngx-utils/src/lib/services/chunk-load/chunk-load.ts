import { inject } from '@angular/core';
import type { Route, Routes } from '@angular/router';
import { ConnectionQualityService } from '../connection-quality/connection-quality.service';

/**
 * What each browser says when a lazy chunk (`import()`) cannot be fetched.
 * Bundlers that name the error (webpack's `ChunkLoadError`) are matched by
 * name instead.
 */
const CHUNK_LOAD_MESSAGES: readonly RegExp[] = [
    /Failed to fetch dynamically imported module/i, // Chromium
    /error loading dynamically imported module/i, // Firefox
    /Importing a module script failed/i, // Safari
    /Loading (CSS )?chunk [\w-]+ failed/i, // webpack
    /Unable to preload CSS/i, // vite
];

/** Whether `error` is a lazy chunk that failed to load, not a bug in it. */
export function isChunkLoadError(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false;
    const { name, message } = error as { name?: unknown; message?: unknown };
    if (name === 'ChunkLoadError') return true;
    return typeof message === 'string' && CHUNK_LOAD_MESSAGES.some(re => re.test(message));
}

export interface ChunkRetryOptions {
    /**
     * Wait this long before each further attempt; its length is the number of
     * retries. Short on purpose: a person is waiting on a navigation, and
     * ChunkLoadRecoveryService offers a reload once these run out.
     */
    retryDelaysMs?: readonly number[];
}

export const DEFAULT_CHUNK_RETRY_DELAYS_MS: readonly number[] = [1_000, 3_000];

/**
 * Runs `load`, retrying with backoff while it fails with a chunk load error.
 * Any other error (the chunk loaded and threw) is not retried.
 *
 * Some browsers remember a failed module fetch for the life of the document
 * and fail the retry at once; the backoff is cheap there, and a reload (which
 * starts a new document) is the fallback, not more retries.
 */
export async function loadChunkWithRetry<T>(
    load: () => Promise<T>,
    options: ChunkRetryOptions = {},
): Promise<T> {
    const delays = options.retryDelaysMs ?? DEFAULT_CHUNK_RETRY_DELAYS_MS;
    for (let attempt = 0; ; attempt++) {
        try {
            return await load();
        } catch (error) {
            if (!isChunkLoadError(error) || attempt >= delays.length) throw error;
            await new Promise(resolve => setTimeout(resolve, delays[attempt]));
        }
    }
}

function isPromiseLike<T>(value: unknown): value is PromiseLike<T> {
    return typeof (value as PromiseLike<T> | null)?.then === 'function';
}

/** The router calls loaders in an injection context; a direct call has none. */
function injectQuality(): ConnectionQualityService | null {
    try {
        return inject(ConnectionQualityService, { optional: true });
    } catch {
        return null;
    }
}

function retrying<T>(load: () => T, options: ChunkRetryOptions): () => T {
    return () => {
        const first = load();
        if (!isPromiseLike(first)) return first;
        const settle = injectQuality()?.begin('chunk');
        let pending: PromiseLike<unknown> | undefined = first;
        const loaded = loadChunkWithRetry(() => {
            const attempt = pending ?? (load() as PromiseLike<unknown>);
            pending = undefined;
            return Promise.resolve(attempt);
        }, options);
        loaded.then(
            () => settle?.('ok'),
            error => settle?.(isChunkLoadError(error) ? 'failed' : 'ok'),
        );
        return loaded as T;
    };
}

/**
 * Wraps every `loadComponent` and `loadChildren` in `routes` (recursively)
 * with loadChunkWithRetry, and times each load for ConnectionQualityService
 * so a slow or failed chunk shows the slow-connection banner.
 */
export function withChunkLoadRetry(routes: Routes, options: ChunkRetryOptions = {}): Routes {
    return routes.map(route => {
        const wrapped: Route = { ...route };
        if (route.loadComponent) wrapped.loadComponent = retrying(route.loadComponent, options);
        if (route.loadChildren) wrapped.loadChildren = retrying(route.loadChildren, options);
        if (route.children) wrapped.children = withChunkLoadRetry(route.children, options);
        return wrapped;
    });
}
