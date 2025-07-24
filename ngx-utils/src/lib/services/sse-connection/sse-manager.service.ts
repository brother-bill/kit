import { Injectable, inject, OnDestroy } from '@angular/core';
import {
    Observable,
    BehaviorSubject,
    defer,
    from,
    switchMap,
    retryWhen,
    delay,
    take,
    catchError,
    tap,
    share,
    EMPTY,
    filter,
    map,
    Subject,
} from 'rxjs';
import { AuthService } from '@singularity/ngx-auth';
import { SseConnection } from './sse-connection.service';

export interface SseConfig {
    endpoint: string;
    requiresAuth: boolean;
    tokenType?: 'sse' | 'bearer';
    maxRetries?: number;
    baseRetryDelay?: number;
    maxRetryDelay?: number;
}

export interface SseEvent<T = any> {
    type: string;
    data: T;
    timestamp: Date;
    raw: MessageEvent;
}

export type SseStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

// Root-level manager for cross-SSE communication and global state
@Injectable({ providedIn: 'root' })
export class SseManager {
    private readonly activeConnections = new Map<string, SseConnection>();
    private readonly globalEvents$ = new Subject<{
        connectionId: string;
        event: SseEvent;
    }>();

    // Global event stream across all SSE connections
    readonly allEvents$ = this.globalEvents$.asObservable();

    registerConnection(connectionId: string, connection: SseConnection): void {
        this.activeConnections.set(connectionId, connection);
    }

    unregisterConnection(connectionId: string): void {
        this.activeConnections.delete(connectionId);
    }

    emitGlobalEvent(connectionId: string, event: SseEvent): void {
        this.globalEvents$.next({ connectionId, event });
    }

    getConnectionStatus(connectionId: string): Observable<SseStatus> {
        const connection = this.activeConnections.get(connectionId);
        return connection
            ? connection.status$
            : new BehaviorSubject<SseStatus>('disconnected');
    }

    getAllConnections(): Map<string, SseConnection> {
        return new Map(this.activeConnections);
    }

    disconnectAll(): void {
        this.activeConnections.forEach(connection => {
            connection.stop();
        });
        this.activeConnections.clear();
    }

    // Get events from specific connection
    getEventsFor(
        connectionId: string,
        eventType?: string,
    ): Observable<SseEvent> {
        return this.allEvents$.pipe(
            filter(({ connectionId: id }) => id === connectionId),
            map(({ event }) => event),
            filter(event => !eventType || event.type === eventType),
        );
    }
}
