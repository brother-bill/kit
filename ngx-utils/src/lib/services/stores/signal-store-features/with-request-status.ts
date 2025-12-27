import { computed } from '@angular/core';
import { signalStoreFeature, withComputed, withState } from '@ngrx/signals';

export type RequestStatus = 'idle' | 'pending' | 'fulfilled' | { error: string };

export interface RequestStatusState {
    requestStatus: RequestStatus;
}

/**
 * https://ngrx.io/guide/signals/signal-store/custom-store-features
 * Adds request status tracking to a SignalStore.
 *
 * Provides:
 * - `requestStatus` signal: 'idle' | 'pending' | 'fulfilled' | { error: string }
 * - `isPending` computed: true when request is in progress
 * - `isFulfilled` computed: true when request completed successfully
 * - `error` computed: error message or null
 *
 * Use with state updaters: `setPending()`, `setFulfilled()`, `setError(msg)`
 *
 * @example
 * ```typescript
 * const BooksStore = signalStore(
 *   withEntities<Book>(),
 *   withRequestStatus(),
 *   withMethods((store, api = inject(BooksService)) => ({
 *     async loadAll() {
 *       patchState(store, setPending());
 *       const books = await api.getAll();
 *       patchState(store, setAllEntities(books), setFulfilled());
 *     },
 *   }))
 * );
 * ```
 */
export function withRequestStatus() {
    return signalStoreFeature(
        withState<RequestStatusState>({ requestStatus: 'idle' }),
        withComputed(({ requestStatus }) => ({
            isPending: computed(() => requestStatus() === 'pending'),
            isFulfilled: computed(() => requestStatus() === 'fulfilled'),
            error: computed(() => {
                const status = requestStatus();
                return typeof status === 'object' ? status.error : null;
            }),
        })),
    );
}

// State updaters - use with patchState()

export function setPending(): RequestStatusState {
    return { requestStatus: 'pending' };
}

export function setFulfilled(): RequestStatusState {
    return { requestStatus: 'fulfilled' };
}

export function setError(error: string): RequestStatusState {
    return { requestStatus: { error } };
}

export function setIdle(): RequestStatusState {
    return { requestStatus: 'idle' };
}
