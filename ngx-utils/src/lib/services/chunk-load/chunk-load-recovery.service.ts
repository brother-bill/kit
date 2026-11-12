import type { EnvironmentProviders, Signal } from '@angular/core';
import {
    DestroyRef,
    Injectable,
    InjectionToken,
    PLATFORM_ID,
    inject,
    makeEnvironmentProviders,
    provideEnvironmentInitializer,
    signal,
} from '@angular/core';
import { DOCUMENT, Location, isPlatformBrowser } from '@angular/common';
import { NavigationEnd, NavigationError, Router } from '@angular/router';
import { ConnectionQualityService } from '../connection-quality/connection-quality.service';
import { isChunkLoadError } from './chunk-load';

/** Loads a URL as a new document. A token so tests need not leave the page. */
export const FULL_PAGE_NAVIGATION = new InjectionToken<(url: string) => void>(
    'FULL_PAGE_NAVIGATION',
    {
        providedIn: 'root',
        factory: () => {
            const document = inject(DOCUMENT);
            return url => document.location.assign(url);
        },
    },
);

/**
 * Turns a lazy route whose chunk never arrived into something a person can
 * act on. Without it a failed `loadComponent` leaves the outlet empty: on a
 * first visit to a deep link that is a blank page with no way forward.
 *
 * A navigation that fails with a chunk load error (after withChunkLoadRetry
 * has run out of retries) sets `failedUrl`, which LibPageLoadErrorComponent
 * shows with a Retry button; the next successful navigation clears it. A
 * chunk that fails outside the router (a lazily imported dialog) is reported
 * to ConnectionQualityService, so the slow-connection banner still says why.
 */
@Injectable({ providedIn: 'root' })
export class ChunkLoadRecoveryService {
    private readonly router = inject(Router);
    private readonly location = inject(Location);
    private readonly document = inject(DOCUMENT);
    private readonly navigate = inject(FULL_PAGE_NAVIGATION);
    private readonly quality = inject(ConnectionQualityService);
    private readonly destroyRef = inject(DestroyRef);
    private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
    private readonly failed = signal<string | null>(null);
    private started = false;

    /** The URL whose page could not be loaded, or null. */
    readonly failedUrl: Signal<string | null> = this.failed.asReadonly();

    start(): void {
        if (this.started || !this.browser) return;
        this.started = true;
        const subscription = this.router.events.subscribe(event => {
            if (event instanceof NavigationError && isChunkLoadError(event.error)) {
                this.failed.set(event.url);
            } else if (event instanceof NavigationEnd) {
                this.failed.set(null);
            }
        });
        const view = this.document.defaultView;
        view?.addEventListener('unhandledrejection', this.onUnhandledRejection);
        this.destroyRef.onDestroy(() => {
            subscription.unsubscribe();
            view?.removeEventListener('unhandledrejection', this.onUnhandledRejection);
        });
    }

    /**
     * Loads the failed page as a new document. Retrying inside this one is
     * what withChunkLoadRetry already did, and some browsers keep failing a
     * module they once failed to fetch until the document is replaced.
     */
    retry(): void {
        const url = this.failed();
        if (url === null) return;
        this.navigate(this.location.prepareExternalUrl(url));
    }

    private readonly onUnhandledRejection = (event: PromiseRejectionEvent): void => {
        if (isChunkLoadError(event.reason)) this.quality.begin('chunk')('failed');
    };
}

/** Starts ChunkLoadRecoveryService with the app. Pair with withChunkLoadRetry. */
export function provideChunkLoadRecovery(): EnvironmentProviders {
    return makeEnvironmentProviders([
        provideEnvironmentInitializer(() => inject(ChunkLoadRecoveryService).start()),
    ]);
}
