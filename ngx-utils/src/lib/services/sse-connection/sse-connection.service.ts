import { inject, Injectable, InjectionToken, OnDestroy } from '@angular/core';
import { BehaviorSubject, Observable, Subject } from 'rxjs';
import {
    SseConfig,
    SseEvent,
    SseManager,
    SseStatus,
} from './sse-manager.service';
import { AuthService } from '@singularity/ngx-auth';
import { FinancialService as GeneratedFinancialService } from '@singularity/ngx-api';

export class SseConnection {
    private readonly authService = inject(AuthService);
    private readonly gFinancialService = inject(GeneratedFinancialService);
    private readonly sseManager = inject(SseManager);

    private eventSource: EventSource | null = null;
    private reconnectAttempts = 0;
    private reconnectTimer: any = null;
    private isStarted = false;

    private readonly statusSubject = new BehaviorSubject<SseStatus>(
        'disconnected',
    );
    private readonly eventsSubject = new Subject<SseEvent>();
    private readonly destroySubject = new Subject<void>();

    readonly status$ = this.statusSubject.asObservable();
    readonly events$ = this.eventsSubject.asObservable();

    private readonly defaultConfig: Required<SseConfig> = {
        endpoint: '',
        requiresAuth: true,
        tokenType: 'sse',
        maxRetries: 5,
        baseRetryDelay: 1000,
        maxRetryDelay: 30000,
    };

    private finalConfig: Required<SseConfig> = { ...this.defaultConfig };
    private connectionId = '';
    private isConfigured = false;

    configure(connectionId: string, config: SseConfig): void {
        this.connectionId = connectionId;
        this.finalConfig = { ...this.defaultConfig, ...config };
        this.isConfigured = true;

        // Register with global manager
        this.sseManager.registerConnection(this.connectionId, this);

        // Forward events to global manager
        this.events$.subscribe(event => {
            this.sseManager.emitGlobalEvent(this.connectionId, event);
        });
    }

    start(): Observable<SseEvent> {
        if (!this.isConfigured) {
            throw new Error('SseConnection must be configured before starting');
        }

        if (this.isStarted) {
            return this.events$;
        }

        this.isStarted = true;
        this.statusSubject.next('connecting');
        this.startConnection();
        return this.events$;
    }

    stop(): void {
        this.isStarted = false;
        this.cleanup();
        this.statusSubject.next('disconnected');
    }

    reconnect(): void {
        console.log(`Manual reconnection requested for ${this.connectionId}`);
        this.reconnectAttempts = 0;
        this.stop();
        setTimeout(() => this.start().subscribe(), 100);
    }

    destroy(): void {
        this.stop();
        if (this.isConfigured) {
            this.sseManager.unregisterConnection(this.connectionId);
        }
        this.destroySubject.next();
        this.destroySubject.complete();
    }

    private async startConnection(): Promise<void> {
        try {
            const token = await this.getAuthToken();
            this.createEventSource(token);
        } catch (error) {
            console.error(
                `Failed to get auth token for ${this.connectionId}:`,
                error,
            );
            this.handleConnectionError(error);
        }
    }

    private async getAuthToken(): Promise<string> {
        if (!this.finalConfig.requiresAuth) {
            return '';
        }

        if (this.finalConfig.tokenType === 'sse') {
            return await this.authService.getSseToken();
        } else {
            // For bearer tokens, we'll need to use a different approach
            // since we can't access httpOnly cookies directly
            throw new Error(
                'Bearer token not supported with httpOnly cookies. Use SSE token instead.',
            );
        }
    }

    private createEventSource(token: string): void {
        this.cleanup();

        const url = this.buildUrl(token);
        this.eventSource = new EventSource(url, { withCredentials: true });

        this.eventSource.onopen = () => {
            console.log(`SSE connected: ${this.connectionId}`);
            this.statusSubject.next('connected');
            this.reconnectAttempts = 0;
            this.clearReconnectTimer();
        };

        this.eventSource.onmessage = event => {
            try {
                const data = JSON.parse(event.data);
                const sseEvent: SseEvent = {
                    type: data.type || 'message',
                    data: data,
                    timestamp: new Date(),
                    raw: event,
                };

                this.eventsSubject.next(sseEvent);
            } catch (error) {
                console.error(
                    `SSE parse error for ${this.connectionId}:`,
                    error,
                );
            }
        };

        this.eventSource.onerror = error => {
            console.warn(
                `SSE error for ${this.connectionId}:`,
                error,
                new Date().toISOString(),
            );
            this.handleConnectionError(error);
        };
    }

    private buildUrl(token: string): string {
        const baseUrl = this.gFinancialService.configuration.basePath;
        let url = `${baseUrl}${this.finalConfig.endpoint}`;

        if (this.finalConfig.requiresAuth && token) {
            const separator = url.includes('?') ? '&' : '?';
            url += `${separator}token=${encodeURIComponent(token)}`;
        }

        return url;
    }

    private handleConnectionError(error: any): void {
        this.statusSubject.next('error');

        if (this.eventSource?.readyState === EventSource.CLOSED) {
            // this.scheduleReconnect();
        }
    }

    private scheduleReconnect(): void {
        if (!this.isStarted) return; // Don't reconnect if stopped

        if (this.reconnectAttempts >= this.finalConfig.maxRetries) {
            console.error(
                `Max reconnection attempts reached for ${this.connectionId}`,
            );
            this.statusSubject.next('error');
            return;
        }

        const delay = Math.min(
            this.finalConfig.baseRetryDelay *
                Math.pow(2, this.reconnectAttempts),
            this.finalConfig.maxRetryDelay,
        );

        this.reconnectAttempts++;
        console.log(
            `Scheduling reconnect for ${this.connectionId} in ${delay}ms (attempt ${this.reconnectAttempts})`,
        );

        this.reconnectTimer = setTimeout(() => {
            this.startConnection();
        }, delay);
    }

    private cleanup(): void {
        if (this.eventSource) {
            this.eventSource.close();
            this.eventSource = null;
        }
        this.clearReconnectTimer();
    }

    private clearReconnectTimer(): void {
        if (this.reconnectTimer) {
            clearTimeout(this.reconnectTimer);
            this.reconnectTimer = null;
        }
    }
}
