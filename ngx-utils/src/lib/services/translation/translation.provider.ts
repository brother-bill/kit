import { importProvidersFrom } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { TranslateLoader, TranslateModule } from '@ngx-translate/core';
import { TranslateHttpLoader } from '@ngx-translate/http-loader';

// path relies on "input" in angular.json
export function createTranslateLoader(http: HttpClient, path = 'i18n/') {
    return new TranslateHttpLoader(http, path, '.json');
}

export function provideTranslation(defaultLang = 'en') {
    return importProvidersFrom(
        TranslateModule.forRoot({
            defaultLanguage: defaultLang,
            loader: {
                provide: TranslateLoader,
                useFactory: createTranslateLoader,
                deps: [HttpClient],
            },
        }),
    );
}
