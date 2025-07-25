// improved-base-store.service.ts
import { Injectable, OnDestroy } from '@angular/core';
import {
    BehaviorSubject,
    Observable,
    scan,
    shareReplay,
    startWith,
    Subject,
} from 'rxjs';
import {
    distinctUntilChanged,
    filter,
    map,
    switchMap,
    takeUntil,
    tap,
} from 'rxjs/operators';

export interface Action<T = unknown> {
    type: string;
    payload?: T;
}

// Type-safe action creator
export type ActionCreator<T = void> = T extends void
    ? () => Action<void>
    : (payload: T) => Action<T>;

@Injectable()
export abstract class BaseStore<T> implements OnDestroy {
    private state$: Observable<T>;
    private currentState$ = new BehaviorSubject<T | null>(null);
    protected destroy$: Subject<void> = new Subject<void>();
    private readonly _actions$ = new Subject<Action>();
    readonly actions$: Observable<Action> = this._actions$.asObservable();

    protected constructor(initialState: T) {
        this.state$ = this.actions$.pipe(
            scan((state, action) => this.reducer(state, action), initialState),
            startWith(initialState),
            tap(state => this.currentState$.next(state)),
            shareReplay(1),
        );

        this.state$.pipe(takeUntil(this.destroy$)).subscribe();
        this.setupEffects();
    }

    protected abstract reducer(state: T, action: Action): T;

    protected setupEffects(): void {
        // override in derived classes
    }

    protected createEffect<P = unknown>(
        actionType: string,
        handler: (action: Action<P>) => Observable<Action>,
    ): void {
        this.actions$
            .pipe(
                filter(
                    (action): action is Action<P> => action.type === actionType,
                ),
                switchMap(handler),
                takeUntil(this.destroy$),
            )
            .subscribe(result => this.dispatch(result));
    }

    protected dispatch(action: Action): void {
        this._actions$.next(action);
    }

    // Improved type-safe action creator
    protected createAction<P = void>(type: string): ActionCreator<P> {
        return ((payload?: P) => ({ type, payload })) as ActionCreator<P>;
    }

    protected select(): Observable<T>;
    protected select<K>(selectorFn: (state: T) => K): Observable<K>;
    protected select<K>(selectorFn?: (state: T) => K): Observable<T | K> {
        if (!selectorFn) {
            return this.state$;
        }
        return this.state$.pipe(map(selectorFn), distinctUntilChanged());
    }

    protected getCurrentState(): T {
        const current = this.currentState$.value;
        if (current === null) {
            throw new Error(
                'State not initialized. Make sure to subscribe to state$ first.',
            );
        }
        return current;
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
        this.currentState$.complete();
    }
}
