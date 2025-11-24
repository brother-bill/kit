import type { OnDestroy } from '@angular/core';
import { Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import { BehaviorSubject } from 'rxjs';
import { map, distinctUntilChanged } from 'rxjs/operators';

// Fix: Constrain T to be an object
@Injectable()
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export abstract class SimpleStore<T extends Record<string, any>> implements OnDestroy {
    private readonly state$: BehaviorSubject<T>;

    // eslint-disable-next-line @angular-eslint/prefer-inject
    protected constructor(initialState: T) {
        this.state$ = new BehaviorSubject<T>(initialState);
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
        this.state$.complete();
    }
}
