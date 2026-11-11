/**
 * The head, as data: what one page says about itself to a crawler, a search
 * result and a link unfurler.
 *
 * `SeoService.apply()` writes it, and the rule is the same for every field:
 * a field that is present is UPSERTED (one tag, never two), and a field that
 * is absent is REMOVED, never inherited from the previous page or left as
 * `index.html` shipped it. The one exception is `title`, which is left alone
 * when absent (see below).
 *
 * That rule is the point. A site's `index.html` ships the landing page's
 * description, canonical and sharing card statically, so a crawler that does
 * not run JavaScript still sees them, which means every other page starts
 * life claiming to be the homepage until something takes the claim away.
 */
export interface RouteSeo {
    /**
     * `<title>`. Absent means a component owns it (client-time's ops shell
     * puts a live count in its title), so the current title is LEFT, rather
     * than flashing the bare site name for the instant before that component
     * sets its own.
     */
    title?: string;
    /** `<meta name="description">`. */
    description?: string;
    /** Absolute URL for `<link rel="canonical">`. */
    canonical?: string;
    /** `<meta name="robots">`, e.g. `'noindex, nofollow'`. */
    robots?: string;
    /**
     * The page's own Open Graph / Twitter claims (`og:title`,
     * `og:description`, `og:url`, `twitter:title`, `twitter:description`).
     * Absent means REMOVED, so a page without its own card never carries the
     * landing page's. Site-wide tags (`og:site_name`, `og:type`, `og:locale`,
     * `twitter:card`, the brand image) describe the site, not a page, and are
     * never touched.
     */
    sharing?: RouteSharing;
    /**
     * One JSON-LD payload, written to `<script id="seo-json-ld">`. Absent
     * removes THAT script only: a static JSON-LD block in `index.html` (no
     * id) is the site's and is never touched.
     */
    jsonLd?: object;
}

/** What a link unfurler shows for a page. */
export interface RouteSharing {
    title: string;
    description: string;
    /** Absolute; the same URL as the page's canonical. */
    url: string;
}
