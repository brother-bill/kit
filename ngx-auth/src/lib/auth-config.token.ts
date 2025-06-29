import { InjectionToken } from '@angular/core';

export type AuthConfig = object;

export const AUTH_CONFIG = new InjectionToken<AuthConfig>('AUTH_CONFIG');
