import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RouteSeo } from './route-seo';
import { SEO_JSON_LD_ID, SeoService } from './seo.service';

/**
 * The head primitives. The service's real job is REMOVAL: a site's index.html
 * ships the landing page's head statically, and on any other page those tags
 * are claims about a page the visitor is not on. Fixtures here are generic;
 * each app's own spec pins its route data through the same service.
 */
describe('SeoService', () => {
    let seo: SeoService;

    const MANAGED = [
        'meta[name="description"]',
        'meta[name="robots"]',
        'link[rel="canonical"]',
        'meta[property^="og:"]',
        'meta[name^="twitter:"]',
        'script[type="application/ld+json"]',
    ];

    const LANDING_TITLE = 'Example — home';
    const LANDING_DESCRIPTION = 'The landing page of an example site.';
    const LANDING: RouteSeo = {
        title: LANDING_TITLE,
        description: LANDING_DESCRIPTION,
        canonical: 'https://example.com/',
        robots: 'index, follow',
        sharing: { title: LANDING_TITLE, description: LANDING_DESCRIPTION, url: 'https://example.com/' },
        jsonLd: { '@context': 'https://schema.org', '@type': 'WebSite', url: 'https://example.com/' },
    };
    const PRIVATE: RouteSeo = { title: 'Example — admin', robots: 'noindex, nofollow' };

    /** A static index.html head: page-level tags, two site-wide ones, and a static JSON-LD block. */
    function seedIndexHtml(): void {
        clear();
        const add = (tag: string, attrs: Record<string, string>, text?: string): void => {
            const element = document.createElement(tag);
            for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
            if (text !== undefined) element.textContent = text;
            document.head.append(element);
        };
        add('meta', { name: 'description', content: LANDING_DESCRIPTION });
        add('meta', { name: 'robots', content: 'index, follow' });
        add('link', { rel: 'canonical', href: 'https://example.com/' });
        add('meta', { property: 'og:title', content: LANDING_TITLE });
        add('meta', { property: 'og:description', content: LANDING_DESCRIPTION });
        add('meta', { property: 'og:url', content: 'https://example.com/' });
        add('meta', { property: 'og:site_name', content: 'Example' });
        add('meta', { name: 'twitter:title', content: LANDING_TITLE });
        add('meta', { name: 'twitter:description', content: LANDING_DESCRIPTION });
        add('meta', { name: 'twitter:card', content: 'summary_large_image' });
        add('script', { type: 'application/ld+json', 'data-static': '' }, '{"@type":"Person"}');
        document.title = LANDING_TITLE;
    }

    function clear(): void {
        for (const selector of MANAGED) document.head.querySelectorAll(selector).forEach(element => element.remove());
    }

    const canonical = (): string | null =>
        document.head.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? null;
    const meta = (name: string): string | null =>
        document.head.querySelector(`meta[name="${name}"]`)?.getAttribute('content') ?? null;
    const og = (property: string): string | null =>
        document.head.querySelector(`meta[property="${property}"]`)?.getAttribute('content') ?? null;
    const jsonLd = (): HTMLElement | null => document.getElementById(SEO_JSON_LD_ID);
    const count = (selector: string): number => document.head.querySelectorAll(selector).length;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        seo = TestBed.inject(SeoService);
        seedIndexHtml();
    });

    afterEach(clear);

    it('writes every field a page declares', () => {
        seo.apply(LANDING);

        expect(document.title).toBe(LANDING_TITLE);
        expect(meta('description')).toBe(LANDING_DESCRIPTION);
        expect(meta('robots')).toBe('index, follow');
        expect(canonical()).toBe('https://example.com/');
        expect(og('og:title')).toBe(LANDING_TITLE);
        expect(og('og:description')).toBe(LANDING_DESCRIPTION);
        expect(og('og:url')).toBe('https://example.com/');
        expect(meta('twitter:title')).toBe(LANDING_TITLE);
        expect(meta('twitter:description')).toBe(LANDING_DESCRIPTION);
        expect(JSON.parse(jsonLd()?.textContent ?? '')).toEqual(LANDING.jsonLd);
        expect(jsonLd()?.getAttribute('type')).toBe('application/ld+json');
    });

    it('removes everything a page does not declare, instead of inheriting it', () => {
        seo.apply(LANDING);
        seo.apply(PRIVATE);

        expect(document.title).toBe('Example — admin');
        expect(meta('robots')).toBe('noindex, nofollow');
        expect(meta('description')).toBeNull();
        expect(canonical()).toBeNull();
        for (const property of ['og:title', 'og:description', 'og:url']) expect(og(property)).toBeNull();
        expect(meta('twitter:title')).toBeNull();
        expect(meta('twitter:description')).toBeNull();
        expect(jsonLd()).toBeNull();
    });

    it('removes the statically shipped page-level tags on a cold load onto another page', () => {
        seo.apply(PRIVATE);

        expect(meta('description')).toBeNull();
        expect(canonical()).toBeNull();
        expect(og('og:url')).toBeNull();
        expect(document.head.innerHTML).not.toContain(LANDING_DESCRIPTION);
    });

    it('never touches site-wide tags or a static JSON-LD block', () => {
        seo.apply(LANDING);
        seo.apply(PRIVATE);

        expect(og('og:site_name')).toBe('Example');
        expect(meta('twitter:card')).toBe('summary_large_image');
        expect(document.head.querySelector('script[data-static]')?.textContent).toBe('{"@type":"Person"}');
    });

    it('re-creates removed tags when the visitor comes back, one of each', () => {
        seo.apply(LANDING);
        seo.apply(PRIVATE);
        seo.apply(LANDING);
        seo.apply(LANDING);

        expect(canonical()).toBe('https://example.com/');
        expect(meta('description')).toBe(LANDING_DESCRIPTION);
        for (const selector of [
            'link[rel="canonical"]',
            'meta[name="description"]',
            'meta[name="robots"]',
            'meta[property="og:title"]',
            'meta[property="og:url"]',
            'meta[name="twitter:title"]',
            `#${SEO_JSON_LD_ID}`,
        ]) {
            expect(count(selector)).toBe(1);
        }
    });

    it('keeps the current title when a page declares none', () => {
        // A component owns that title (client-time's ops shell); blanking it
        // here would flash the site name before the component sets its own.
        document.title = 'Board (3) · Example';
        seo.apply({ robots: 'noindex, nofollow' });

        expect(document.title).toBe('Board (3) · Example');
        expect(meta('robots')).toBe('noindex, nofollow');
    });

    it('escapes "<" in JSON-LD, so a string can never close the script early', () => {
        seo.apply({ title: 'x', jsonLd: { name: '</script><script>alert(1)</script>' } });

        const text = jsonLd()?.textContent ?? '';
        expect(text).not.toContain('<');
        expect(JSON.parse(text)).toEqual({ name: '</script><script>alert(1)</script>' });
    });
});
