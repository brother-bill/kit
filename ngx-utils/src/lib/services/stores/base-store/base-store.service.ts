// improved-base-store.service.ts
import {
    BehaviorSubject,
    concatMap,
    exhaustMap,
    mergeMap,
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
import { Injectable, OnDestroy } from '@angular/core';

export interface Action<T = unknown> {
    type: string;
    payload?: T;
}

// Type-safe action creator
export type ActionCreator<T = void> = T extends void
    ? () => Action<void>
    : (payload: T) => Action<T>;

type EffectStrategy = 'switch' | 'merge' | 'concat' | 'exhaust';

@Injectable()
export abstract class BaseStore<T> {
    private readonly destroy$ = new Subject<void>();
    private readonly state$: BehaviorSubject<T>;
    private readonly actions$ = new Subject<Action>();

    // eslint-disable-next-line @angular-eslint/prefer-inject
    protected constructor(initialState: T) {
        this.state$ = new BehaviorSubject<T>(initialState);
        this.actions$
            .pipe(
                scan((s, a) => this.reducer(s, a), initialState),
                takeUntil(this.destroy$),
            )
            .subscribe(this.state$);

        this.setupEffects();
    }

    protected abstract reducer(state: T, action: Action): T;
    protected setupEffects(): void {
        //
    }

    protected createEffect<P = unknown>(
        actionType: string,
        handler: (action: Action<P>) => Observable<Action>,
        strategy: EffectStrategy = 'switch',
    ): void {
        const op =
            strategy === 'merge'
                ? mergeMap
                : strategy === 'concat'
                ? concatMap
                : strategy === 'exhaust'
                ? exhaustMap
                : switchMap;

        this.actions$
            .pipe(
                filter((a): a is Action<P> => a.type === actionType),
                op(handler),
                takeUntil(this.destroy$),
            )
            .subscribe(result => this.dispatch(result));
    }

    protected dispatch(action: Action): void {
        this.actions$.next(action);
    }

    protected patchState(patch: Partial<T>): void {
        this.state$.next({ ...this.state$.value, ...patch });
    }

    protected select(): Observable<T>;
    protected select<K>(selectorFn: (state: T) => K): Observable<K>;
    protected select<K>(selectorFn?: (state: T) => K): Observable<T | K> {
        if (!selectorFn) {
            return this.state$.asObservable();
        }
        return this.state$.pipe(map(selectorFn), distinctUntilChanged());
    }

    protected state(): T {
        return this.state$.value;
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
        this.state$.complete();
    }
}
