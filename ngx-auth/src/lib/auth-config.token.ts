import { InjectionToken } from '@angular/core';

export interface AuthConfig {
    apiBaseUrl: string;
    tokenMode?: 'cookie' | 'bearer';
}

export const AUTH_CONFIG = new InjectionToken<AuthConfig>('AUTH_CONFIG');
