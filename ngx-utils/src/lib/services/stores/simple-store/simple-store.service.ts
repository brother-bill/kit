import { Injectable, OnDestroy, Signal, computed, signal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { Observable, Subject, from, of, lastValueFrom } from 'rxjs';
import {
    takeUntil,
    tap,
    catchError,
    finalize,
    shareReplay,
    first,
    map,
    distinctUntilChanged,
} from 'rxjs/operators';

// Fix: Constrain T to be an object
@Injectable()
export abstract class SimpleStore<T extends Record<string, any>>
    implements OnDestroy
{
    private readonly destroy$ = new Subject<void>();
    private readonly state = signal<T>(this.getInitialState());

    // Track ongoing operations to prevent duplicates
    private readonly activeOperations = new Map<string, Promise<any>>();

    // Expose state as a readonly signal
    protected readonly store = this.state.asReadonly();

    // Store the state observable created in injection context
    // protected readonly state$: Observable<T> = toObservable(this.state).pipe(
    //   takeUntil(this.destroy$),
    //   shareReplay(1),
    // );

    constructor() {
        // Initialize state
        this.state.set(this.getInitialState());
    }

    protected abstract getInitialState(): T;

    // Simple state update method - no actions needed!
    protected setState(updater: T | ((state: T) => T)): void {
        if (typeof updater === 'function') {
            this.state.update(updater as (state: T) => T);
        } else {
            this.state.set(updater);
        }
    }

    // Partial state update helper
    protected patchState(partial: Partial<T>): void {
        this.state.update(state => ({ ...state, ...partial }));
    }

    // Get current state value
    protected getState(): T {
        return this.state();
    }

    // Create computed signals for derived state
    protected select<R>(selector: (state: T) => R): Signal<R> {
        return computed(() => selector(this.state()));
    }

    // Convert to observable using the base state$ created in constructor
    // protected select$<R>(selector: (state: T) => R): Observable<R> {
    //     return this.state$.pipe(
    //         map(state => selector(state)),
    //         distinctUntilChanged(),
    //         shareReplay(1),
    //     );
    // }

    // Handle async operations with automatic loading states AND deduplication
    protected async runAsync<R>(
        operation: () => Promise<R> | Observable<R>,
        options?: {
            onSuccess?: (result: R) => void;
            onError?: (error: any) => void;
            setLoading?: boolean | string; // true for 'loading', or custom property name
            dedupKey?: string;
        },
    ): Promise<R | undefined> {
        const {
            onSuccess,
            onError,
            setLoading = true,
            dedupKey,
        } = options || {};

        // Check for existing operation if dedupKey provided
        if (dedupKey && this.activeOperations.has(dedupKey)) {
            console.log(
                `Operation ${dedupKey} already in progress, reusing...`,
            );
            return this.activeOperations.get(dedupKey) as Promise<
                R | undefined
            >;
        }

        const loadingProp =
            typeof setLoading === 'string' ? setLoading : 'loading';

        // Create the operation promise
        const operationPromise = (async () => {
            if (setLoading && loadingProp in this.getState()) {
                this.patchState({ [loadingProp]: true } as Partial<T>);
            }

            try {
                const source = operation();
                const result = await (source instanceof Observable
                    ? lastValueFrom(source.pipe(takeUntil(this.destroy$)))
                    : source);

                if (result !== undefined && onSuccess) {
                    onSuccess(result);
                }

                return result;
            } catch (error) {
                if (onError) {
                    onError(error);
                } else if ('error' in this.getState()) {
                    // Type-safe way to handle error property
                    const errorMessage =
                        error instanceof Error
                            ? error.message
                            : 'An error occurred';
                    const errorPatch = {
                        error: errorMessage,
                    } as unknown as Partial<T>;
                    this.patchState(errorPatch);
                }
                return undefined;
            } finally {
                if (setLoading && loadingProp in this.getState()) {
                    this.patchState({ [loadingProp]: false } as Partial<T>);
                }

                // Clean up the operation tracking
                if (dedupKey) {
                    this.activeOperations.delete(dedupKey);
                }
            }
        })();

        // Store the operation if dedupKey provided
        if (dedupKey) {
            this.activeOperations.set(dedupKey, operationPromise);
        }

        return operationPromise;
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
        this.activeOperations.clear();
    }
}
