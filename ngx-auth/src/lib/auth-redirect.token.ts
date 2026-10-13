import { InjectionToken } from '@angular/core';

/**
 * Leaves the app for a browser-redirect auth flow (`/api/auth/...`). A token
 * rather than a direct `window.location` write only so that specs can see the
 * URL: jsdom's `location` cannot be spied on. Not exported from the package.
 */
export const AUTH_BROWSER_REDIRECT = new InjectionToken<(url: string) => void>(
    'AUTH_BROWSER_REDIRECT',
    {
        providedIn: 'root',
        factory: () => (url: string) => {
            window.location.href = url;
        },
    },
);
