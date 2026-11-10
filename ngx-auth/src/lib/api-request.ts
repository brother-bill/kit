/**
 * What relative URLs resolve against when there is no browser document to
 * name a base (server rendering). It is not a real origin, so an absolute
 * request URL never matches it, while a relative request still matches a
 * relative `apiBaseUrl`.
 */
const NO_DOCUMENT_BASE = 'http://ngx-auth.invalid/';

/**
 * Whether `url` is a request to the API at `apiBaseUrl`: the same origin
 * (scheme, host and port) and a path at or below the base path, compared on
 * whole segments, so `/api` covers `/api` and `/api/x` but not `/apix`, and
 * `https://api.example.com` never covers `https://api.example.com.evil.test`.
 *
 * Both URLs are resolved the way the browser would send them: relative ones
 * against `documentBase` (the page's `baseURI`), dot segments collapsed. A
 * URL that cannot be resolved is not an API request.
 */
export function isApiRequest(url: string, apiBaseUrl: string, documentBase?: string): boolean {
    const page = /^https?:/i.test(documentBase ?? '') ? documentBase : NO_DOCUMENT_BASE;
    const base = resolve(`${apiBaseUrl.replace(/\/+$/, '')}/`, page);
    const target = resolve(url, page);
    if (!base || !target || base.origin !== target.origin) return false;
    return `${target.pathname}/`.startsWith(base.pathname);
}

function resolve(url: string, base: string | undefined): URL | null {
    try {
        return new URL(url, base);
    } catch {
        return null;
    }
}
