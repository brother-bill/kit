/**
 * A single skip-link target — a shortcut to jump focus to a landmark.
 * @see `LibSkipLinkComponent`
 */
export interface LibSkipLinkTarget {
    /**
     * DOM `id` of the element to focus (without the `#` prefix).
     * The target should ideally be a landmark role (`<main>`, `<nav>`, etc.).
     */
    targetId: string;
    /**
     * Visible link text. If the label looks like an ngx-translate key
     * (no spaces, dot-separated), it will be translated; otherwise rendered
     * as-is.
     */
    label: string;
}
