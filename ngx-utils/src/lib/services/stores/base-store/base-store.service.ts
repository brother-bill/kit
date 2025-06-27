import { Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject, Observable, Subject } from 'rxjs';
import {
    distinctUntilChanged,
    filter,
    map,
    switchMap,
    takeUntil,
} from 'rxjs/operators';

export interface Action<T = unknown> {
    type: string;
    payload?: T;
}

@Injectable()
export abstract class BaseStore<T> implements OnDestroy {
    private state$: BehaviorSubject<T>;
    protected destroy$: Subject<void> = new Subject<void>();

    private readonly actions$$ = new Subject<Action>();
    readonly actions$: Observable<Action> = this.actions$$.asObservable();

    protected constructor(initialState: T) {
        this.state$ = new BehaviorSubject<T>(initialState);

        this.actions$$.pipe(takeUntil(this.destroy$)).subscribe(action => {
            const newState = this.reducer(this.state$.value, action);
            this.state$.next(newState);
        });

        this.setupEffects();
    }

    protected abstract reducer(state: T, action: Action): T;
    protected setupEffects(): void {
        // override
    }

    protected get currentState(): T {
        return this.state$.value;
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
        this.actions$$.next(action);
    }

    protected createAction<P = void>(type: string) {
        return (payload?: P): Action<P> => ({ type, payload });
    }

    protected select(): Observable<T>;
    protected select<K>(selectorFn: (state: T) => K): Observable<K>;
    protected select<K>(selectorFn?: (state: T) => K): Observable<T | K> {
        if (!selectorFn) {
            return this.state$.asObservable();
        }
        return this.state$.pipe(map(selectorFn), distinctUntilChanged());
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }
}
