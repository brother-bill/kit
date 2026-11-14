import {
    DestroyRef,
    Directive,
    ElementRef,
    Renderer2,
    afterNextRender,
    effect,
    inject,
    input,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { injectOptionalTranslate } from '../../../providers/optional-translate';
import { LIB_EXTERNAL_LINK_CONFIG } from './lib-external-link.config';

type ExternalOverride = boolean | 'auto' | '';

/**
 * Global directive that augments every `<a>` element with correct external-link
 * semantics and accessibility. Modeled on Oblique's `ObExternalLinkDirective`
 * (Swiss federal government's Angular framework, github.com/oblique-bit/oblique).
 *
 * Behavior:
 * - Auto-detects external links by comparing the href host to the document's
 *   host. Internal links, same-page fragments, and non-http schemes
 *   (`mailto:`, `tel:`, `sms:`, `javascript:`) are ignored.
 * - External links get `target="_blank"` and `rel="noopener noreferrer"`
 *   (both configurable; existing explicit values are never overwritten).
 * - A screen-reader-only span is appended announcing "opens in new tab"
 *   (via ngx-translate key, with English fallback).
 *
 * Per-link override:
 * ```html
 * <a href="/internal" [libExternalLink]="true">Force external behavior</a>
 * <a href="https://example.com" [libExternalLink]="false">Opt out</a>
 * ```
 *
 * Global configuration:
 * ```ts
 * providers: [
 *   {
 *     provide: LIB_EXTERNAL_LINK_CONFIG,
 *     useValue: {
 *       ...DEFAULT_LIB_EXTERNAL_LINK_CONFIG,
 *       screenReaderLabelKey: 'my_app.external_link',
 *       rel: 'noopener noreferrer nofollow',
 *     },
 *   },
 * ]
 * ```
 *
 * IMPORTANT — GLOBAL SELECTOR:
 * The selector is the bare tag `a`, meaning this directive runs on every
 * anchor element in any component that imports it. This is intentional: you
 * cannot forget to apply it. The tradeoff is that third-party anchors
 * rendered inside your components will also be processed. If that's a
 * problem, use `[libExternalLink]="false"` to opt out per-instance.
 */
// eslint-disable-next-line @angular-eslint/directive-selector
@Directive({ selector: 'a', standalone: true })
export class LibExternalLinkDirective {
    private readonly host = inject(ElementRef<HTMLAnchorElement>).nativeElement;
    private readonly renderer = inject(Renderer2);
    private readonly doc = inject(DOCUMENT);
    private readonly translate = injectOptionalTranslate();
    private readonly config = inject(LIB_EXTERNAL_LINK_CONFIG);
    private readonly destroyRef = inject(DestroyRef);

    /**
     * Override the auto-detection result. Use `true` to force external
     * behavior on a same-host URL, `false` to opt a link out entirely.
     * Default `'auto'` compares href host to document host.
     */
    readonly libExternalLink = input<ExternalOverride>('auto');

    private srOnlyElement?: HTMLSpanElement;

    constructor() {
        // Initial pass + anytime the override input changes.
        effect(() => this.sync());

        // Re-apply on href mutations (e.g. routerLink updates) — next render tick.
        afterNextRender(() => this.sync());

        if (this.translate) {
            this.translate.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
                if (this.srOnlyElement) {
                    this.renderer.setProperty(
                        this.srOnlyElement,
                        'textContent',
                        this.buildLabelText(),
                    );
                }
            });
        }
    }

    private sync(): void {
        if (this.isExternal()) {
            this.applyExternalAttributes();
            this.ensureScreenReaderLabel();
        } else {
            this.removeScreenReaderLabel();
        }
    }

    private isExternal(): boolean {
        const override = this.libExternalLink();
        if (override === true) return true;
        if (override === false) return false;
        return this.isUrlExternal(this.host.href);
    }

    private isUrlExternal(url: string | undefined): boolean {
        if (!url) return false;
        const lower = url.toLowerCase();
        for (const scheme of this.config.ignoredSchemes) {
            if (lower.startsWith(scheme.toLowerCase())) return false;
        }
        if (url.startsWith('#')) return false;
        try {
            const parsed = new URL(url, this.doc.location.href);
            return parsed.host !== this.doc.location.host;
        } catch {
            return false;
        }
    }

    private applyExternalAttributes(): void {
        if (!this.host.hasAttribute('target')) {
            this.renderer.setAttribute(this.host, 'target', this.config.target);
        }
        if (!this.host.hasAttribute('rel')) {
            this.renderer.setAttribute(this.host, 'rel', this.config.rel);
        }
    }

    private ensureScreenReaderLabel(): void {
        const text = this.buildLabelText();
        if (this.srOnlyElement) {
            this.renderer.setProperty(this.srOnlyElement, 'textContent', text);
            return;
        }
        const span = this.renderer.createElement('span') as HTMLSpanElement;
        // Inline visually-hidden styles (WebAIM pattern) — keeps the directive
        // self-contained regardless of consumer stylesheet setup.
        const styles: Record<string, string> = {
            position: 'absolute',
            width: '1px',
            height: '1px',
            padding: '0',
            margin: '-1px',
            overflow: 'hidden',
            clip: 'rect(0, 0, 0, 0)',
            'white-space': 'nowrap',
            'border-width': '0',
        };
        for (const [prop, value] of Object.entries(styles)) {
            this.renderer.setStyle(span, prop, value);
        }
        this.renderer.setProperty(span, 'textContent', text);
        this.renderer.appendChild(this.host, span);
        this.srOnlyElement = span;
    }

    private removeScreenReaderLabel(): void {
        if (this.srOnlyElement) {
            this.renderer.removeChild(this.host, this.srOnlyElement);
            this.srOnlyElement = undefined;
        }
    }

    private buildLabelText(): string {
        const key = this.config.screenReaderLabelKey;
        const fallback = this.config.screenReaderLabelFallback;
        if (!this.translate) return ` (${fallback})`;
        const translated = this.translate.instant(key);
        return ` (${translated && translated !== key ? translated : fallback})`;
    }
}
