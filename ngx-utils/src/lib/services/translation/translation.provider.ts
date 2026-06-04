import { importProvidersFrom, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { TranslateLoader, TranslateModule } from '@ngx-translate/core';
import { TranslateHttpLoader } from '@ngx-translate/http-loader';
import { Observable, of } from 'rxjs';

// path relies on "input" in angular.json
export function createTranslateLoader(http: HttpClient, path = 'i18n/') {
    return new TranslateHttpLoader(http, path, '.json');
}

/**
 * Empty translation loader for SSR - translations load client-side after hydration
 */
export class ServerTranslateLoader implements TranslateLoader {
    getTranslation(_lang: string): Observable<Record<string, string>> {
        // Return empty translations on server - client will load via HTTP after hydration
        return of({});
    }
}

export function createServerAwareTranslateLoader(
    http: HttpClient,
    platformId: object,
    path = 'i18n/',
) {
    if (isPlatformBrowser(platformId)) {
        return new TranslateHttpLoader(http, path, '.json');
    }
    return new ServerTranslateLoader();
}

export function provideTranslation(defaultLang = 'en') {
    return importProvidersFrom(
        TranslateModule.forRoot({
            defaultLanguage: defaultLang,
            loader: {
                provide: TranslateLoader,
                useFactory: createServerAwareTranslateLoader,
                deps: [HttpClient, PLATFORM_ID],
            },
        }),
    );
}
