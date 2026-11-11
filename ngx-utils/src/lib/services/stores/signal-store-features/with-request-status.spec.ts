import { TestBed } from '@angular/core/testing';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { describe, it, expect, beforeEach } from 'vitest';
import {
    setError,
    setFulfilled,
    setIdle,
    setPending,
    withRequestStatus,
    type RequestStatus,
} from './with-request-status';

const TestStore = signalStore(
    withState({ items: [] as string[] }),
    withRequestStatus(),
    withMethods(store => ({
        pending: () => patchState(store, setPending()),
        fulfil: (items: string[]) => patchState(store, { items }, setFulfilled()),
        fail: (message: string) => patchState(store, setError(message)),
        reset: () => patchState(store, setIdle()),
    })),
);

describe('withRequestStatus', () => {
    let store: InstanceType<typeof TestStore>;

    beforeEach(() => {
        TestBed.configureTestingModule({ providers: [TestStore] });
        store = TestBed.inject(TestStore);
    });

    function flags() {
        return {
            requestStatus: store.requestStatus(),
            isPending: store.isPending(),
            isFulfilled: store.isFulfilled(),
            error: store.error(),
        };
    }

    it('starts idle', () => {
        expect(flags()).toEqual({
            requestStatus: 'idle',
            isPending: false,
            isFulfilled: false,
            error: null,
        });
    });

    it('is pending while a request runs', () => {
        store.pending();
        expect(flags()).toEqual({
            requestStatus: 'pending',
            isPending: true,
            isFulfilled: false,
            error: null,
        });
    });

    it('is fulfilled after success, alongside the other state in the same patch', () => {
        store.pending();
        store.fulfil(['a']);
        expect(flags()).toEqual({
            requestStatus: 'fulfilled',
            isPending: false,
            isFulfilled: true,
            error: null,
        });
        expect(store.items()).toEqual(['a']);
    });

    it('exposes the error message and clears pending on failure', () => {
        store.pending();
        store.fail('Network down');
        expect(flags()).toEqual({
            requestStatus: { error: 'Network down' },
            isPending: false,
            isFulfilled: false,
            error: 'Network down',
        });
    });

    it('clears a previous error when a retry starts and when it succeeds', () => {
        store.fail('Network down');
        store.pending();
        expect(store.error()).toBeNull();
        store.fulfil([]);
        expect(store.error()).toBeNull();
        expect(store.isFulfilled()).toBe(true);
    });

    it('returns to idle on reset', () => {
        store.fail('boom');
        store.reset();
        expect(flags()).toEqual({
            requestStatus: 'idle',
            isPending: false,
            isFulfilled: false,
            error: null,
        });
    });
});

describe('request status updaters', () => {
    it.each<[string, () => { requestStatus: RequestStatus }, RequestStatus]>([
        ['setIdle', setIdle, 'idle'],
        ['setPending', setPending, 'pending'],
        ['setFulfilled', setFulfilled, 'fulfilled'],
        ['setError', () => setError('x'), { error: 'x' }],
    ])('%s returns a partial state patch', (_name, updater, expected) => {
        expect(updater()).toEqual({ requestStatus: expected });
    });
});
