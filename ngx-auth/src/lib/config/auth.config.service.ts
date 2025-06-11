import { Injectable, inject, InjectionToken } from '@angular/core';

export interface AuthConfig {
    apiBaseUrl: string;
}

export const AUTH_CONFIG = new InjectionToken<AuthConfig>('AUTH_CONFIG');

@Injectable({
    providedIn: 'root',
})
export class AuthConfigService {
    private config = inject(AUTH_CONFIG);

    get apiBaseUrl(): string {
        return this.config.apiBaseUrl;
    }
}
