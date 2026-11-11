import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import type { RouteSeo } from './route-seo';

/** The id of the one `<script type="application/ld+json">` `apply()` owns. */
export const SEO_JSON_LD_ID = 'seo-json-ld';

/**
 * The head upsert primitives, shared by every site (audit TTM-04).
 *
 * `apply()` is the whole API. Call it from a page component's constructor on
 * a prerendered site (tt-marketing): during prerender the tags are serialized
 * into that route's HTML, so crawlers see them without JavaScript, and after
 * hydration the same call runs again harmlessly. On a client-rendered site
 * (client-time), `provideRouteSeo()` calls it on every navigation from each
 * route's `data.seo` instead.
 *
 * Every mutation is an upsert keyed by a selector or id, so nothing ever
 * duplicates, and everything a `RouteSeo` does not declare is removed; see
 * `route-seo.ts` for why.
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
    private readonly doc = inject(DOCUMENT);
    private readonly titleService = inject(Title);
    private readonly meta = inject(Meta);

    apply(seo: RouteSeo): void {
        if (seo.title) this.titleService.setTitle(seo.title);

        this.upsertMeta('name', 'description', seo.description);
        this.upsertMeta('name', 'robots', seo.robots);
        this.setCanonical(seo.canonical);

        const sharing = seo.sharing;
        this.upsertMeta('property', 'og:title', sharing?.title);
        this.upsertMeta('property', 'og:description', sharing?.description);
        this.upsertMeta('property', 'og:url', sharing?.url);
        this.upsertMeta('name', 'twitter:title', sharing?.title);
        this.upsertMeta('name', 'twitter:description', sharing?.description);

        this.setJsonLd(seo.jsonLd);
    }

    private upsertMeta(attr: 'name' | 'property', key: string, content: string | undefined): void {
        const selector = `${attr}="${key}"`;
        if (content) this.meta.updateTag({ [attr]: key, content }, selector);
        else this.meta.removeTag(selector);
    }

    private setCanonical(url: string | undefined): void {
        let link = this.doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
        if (!url) {
            link?.remove();
            return;
        }
        if (!link) {
            link = this.doc.createElement('link');
            link.setAttribute('rel', 'canonical');
            this.doc.head.appendChild(link);
        }
        link.setAttribute('href', url);
    }

    private setJsonLd(data: object | undefined): void {
        let script = this.doc.getElementById(SEO_JSON_LD_ID);
        if (!data) {
            script?.remove();
            return;
        }
        if (!script) {
            script = this.doc.createElement('script');
            script.setAttribute('type', 'application/ld+json');
            script.id = SEO_JSON_LD_ID;
            this.doc.head.appendChild(script);
        }
        // `<` escaped so a string in the payload can never close the script
        // early (`</script>`); `\u003c` is the same character to a JSON parser.
        script.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
    }
}
