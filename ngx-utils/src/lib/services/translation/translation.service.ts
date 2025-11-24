import type { OnDestroy } from '@angular/core';
import { Injectable, inject } from '@angular/core';
import type { Translation, TranslationObject } from '@ngx-translate/core';
import { TranslateService } from '@ngx-translate/core';
import type { Observable } from 'rxjs';
import { BehaviorSubject, Subject } from 'rxjs';

/**
 * Wrapper service around NGX Translate
 */
@Injectable({
    providedIn: 'root',
})
export class TranslationService implements OnDestroy {
    private destroy$ = new Subject<void>();
    private initialized$ = new BehaviorSubject(false);
    private translate = inject(TranslateService);

    get loaded$() {
        return this.initialized$.asObservable();
    }

    public init(defaultLang = 'en', supportedLangs: string[] = ['en']) {
        if (this.initialized$.value) return;
        this.translate.addLangs(supportedLangs);
        this.translate.setDefaultLang(defaultLang);
        const browserLang = this.translate.getBrowserLang();
        const useLang =
            browserLang && supportedLangs.includes(browserLang) ? browserLang : defaultLang;
        this.translate.use(useLang);
        this.initialized$.next(true);
    }

    public getCurrentLang(): string {
        return this.translate.currentLang;
    }

    public use(lang: string): void {
        this.translate.use(lang);
    }

    public instant(key: string, params?: object): Translation | TranslationObject {
        return this.translate.instant(key, params);
    }

    public get(key: string, params?: object): Observable<string> {
        return this.translate.get(key, params);
    }

    public ngOnDestroy(): void {
        this.initialized$.complete();
        this.destroy$.next();
        this.destroy$.complete();
    }
}
