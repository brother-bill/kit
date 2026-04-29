import type { Provider } from '@angular/core';
import { InjectionToken } from '@angular/core';

/**
 * Configuration for the global external-link directive.
 *
 * @see `LibExternalLinkDirective` — applied globally to every `<a>` element.
 */
export interface LibExternalLinkConfig {
    /** `rel` value applied when a link is detected as external. */
    rel: string;
    /** `target` value applied when a link is detected as external. */
    target: '_blank' | '_self' | '_parent' | '_top' | string;
    /**
     * Translation key (ngx-translate) used for the screen-reader-only suffix
     * that announces "opens in new tab" on external links.
     */
    screenReaderLabelKey: string;
    /**
     * Fallback text used if ngx-translate is not configured or the key has no
     * translation. Also used as the English default.
     */
    screenReaderLabelFallback: string;
    /**
     * URL schemes that are never treated as external (e.g. `mailto:`, `tel:`).
     * Matched case-insensitively at the start of the `href`.
     */
    ignoredSchemes: readonly string[];
}

export const DEFAULT_LIB_EXTERNAL_LINK_CONFIG: LibExternalLinkConfig = {
    rel: 'noopener noreferrer',
    target: '_blank',
    screenReaderLabelKey: 'a11y.opens_in_new_tab',
    screenReaderLabelFallback: 'opens in new tab',
    ignoredSchemes: ['mailto:', 'tel:', 'sms:', 'javascript:'],
};

export const LIB_EXTERNAL_LINK_CONFIG = new InjectionToken<LibExternalLinkConfig>(
    'LIB_EXTERNAL_LINK_CONFIG',
    { factory: () => DEFAULT_LIB_EXTERNAL_LINK_CONFIG },
);

export function provideLibExternalLinkConfig(
    config: Partial<LibExternalLinkConfig>,
): Provider {
    return {
        provide: LIB_EXTERNAL_LINK_CONFIG,
        useValue: { ...DEFAULT_LIB_EXTERNAL_LINK_CONFIG, ...config },
    };
}
