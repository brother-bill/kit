import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    inject,
    input,
    signal,
    ViewEncapsulation,
} from '@angular/core';
import { LibIconComponent } from '../../base/lib-icon/lib-icon.component';
import { injectOptionalTranslate } from '../../../providers/optional-translate';
import {
    PFC_FALLBACK_ICON,
    formatPfcLabel,
    pfcPrimaryDisplay,
    type PfcPrimaryDisplay,
} from './pfc-display';

/**
 * Compact chip presenting a Plaid Personal Finance Category, grouped by its
 * PARENT (primary) category: parent icon + parent label on the parent's tone
 * color pair. Accepts either a primary token (`FOOD_AND_DRINK`) or a detailed
 * token (`FOOD_AND_DRINK_COFFEE`) — both render the parent's presentation,
 * with the humanized detailed token surfaced via the `title` attribute when
 * it differs from the parent (opt out with `detailedInTitle`).
 *
 * Unknown/custom tokens fall back to a neutral surface chip with the generic
 * `category` icon and a title-cased version of the token.
 *
 * Labels resolve through the optional ngx-translate integration using keys
 * `categories.<PRIMARY>`; when the host app has no translation (or no
 * ngx-translate at all) the built-in humanized English label is used.
 *
 * Usage:
 * ```html
 * <lib-category-chip [category]="tx.personal_finance_category?.detailed" />
 * ```
 */
@Component({
    selector: 'lib-category-chip',
    imports: [LibIconComponent],
    template: `
        <span class="lib-category-chip" [attr.data-tone]="tone()" [attr.title]="titleText()">
            <lib-icon class="lib-category-chip__icon" [name]="icon()" />
            <span class="lib-category-chip__label">{{ label() }}</span>
        </span>
    `,
    styles: [
        `
            /* The element, not :host: under ViewEncapsulation.None Angular
               emits :host verbatim and it matches nothing (audit LIB-28;
               scripts/lint-dead-host.mjs). min-width: 0 lets a flex parent
               shrink the chip so its label truncates. */
            lib-category-chip {
                display: inline-flex;
                min-width: 0;
            }

            .lib-category-chip {
                display: inline-flex;
                align-items: center;
                /* max(<px>, <px/16 rem>) (styles/_tokens.scss): the chip box and
                   its icon grow with --lib-ui-scale and the user's default
                   font, never below today's size in material's 87.5% root.
                   The hairline border stays px. */
                gap: max(6px, 0.375rem);
                min-width: 0;
                padding: max(3px, 0.1875rem) max(10px, 0.625rem);
                border-radius: var(--radius-full, 9999px);
                font-size: var(--ui-label-large-size, 0.875rem);
                font-weight: var(--ui-label-large-weight, 500);
                line-height: var(--ui-label-large-line-height, 1.25rem);
                letter-spacing: var(--ui-label-large-tracking, 0.00625rem);
                white-space: nowrap;
                /* Self-carried boundary (WCAG 1.4.11): every M3 container role
                 * sits at the SAME tonal luminance, so a chip can visually
                 * dissolve into any tinted surface it lands on (e.g. the grid's
                 * selected-row primary wash). Deriving the hairline from the
                 * chip's own ink (currentColor) guarantees a visible edge on
                 * every surface, in both modes and high contrast — never rely
                 * on fill alone to separate a tinted component from a tinted
                 * background. */
                border: 1px solid color-mix(in srgb, currentColor 32%, transparent);
                /* Neutral fallback for unknown/custom categories */
                background: var(--ui-surface-container-high);
                color: var(--ui-on-surface);
            }

            .lib-category-chip[data-tone='primary'] {
                background: var(--ui-primary-container);
                color: var(--ui-on-primary-container);
            }

            .lib-category-chip[data-tone='secondary'] {
                background: var(--ui-secondary-container);
                color: var(--ui-on-secondary-container);
            }

            .lib-category-chip[data-tone='tertiary'] {
                background: var(--ui-tertiary-container);
                color: var(--ui-on-tertiary-container);
            }

            .lib-category-chip[data-tone='success'] {
                background: var(--ui-success-container);
                color: var(--ui-on-success-container);
            }

            .lib-category-chip[data-tone='warn'] {
                background: var(--ui-warn-container);
                color: var(--ui-on-warn-container);
            }

            .lib-category-chip[data-tone='info'] {
                background: var(--ui-info-container);
                color: var(--ui-on-info-container);
            }

            .lib-category-chip[data-tone='error'] {
                background: var(--ui-error-container);
                color: var(--ui-on-error-container);
            }

            .lib-category-chip__icon {
                /* An aria-hidden glyph sized to its box, not text, so it
                   carries the same floor as the box. */
                font-size: max(16px, 1rem);
                width: max(16px, 1rem);
                height: max(16px, 1rem);
                flex-shrink: 0;
            }

            .lib-category-chip__label {
                overflow: hidden;
                text-overflow: ellipsis;
            }
        `,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'lib-category-chip-host',
    },
})
export class LibCategoryChipComponent {
    /** Category token: a Plaid primary or detailed token (or null for none). */
    category = input<string | null | undefined>(null);

    /**
     * When the token is a detailed child, expose its humanized form via the
     * `title` attribute (default true).
     */
    detailedInTitle = input<boolean>(true);

    private readonly translate = injectOptionalTranslate();
    private readonly destroyRef = inject(DestroyRef);

    /** Bumped on language change so translated labels recompute. */
    private readonly i18nVersion = signal(0);

    /** Curated display metadata for the parent primary, or null when unknown. */
    private readonly display = computed<PfcPrimaryDisplay | null>(() =>
        pfcPrimaryDisplay(this.category()),
    );

    protected readonly tone = computed(() => this.display()?.tone ?? 'neutral');

    protected readonly icon = computed(() => this.display()?.icon ?? PFC_FALLBACK_ICON);

    protected readonly label = computed(() => {
        this.i18nVersion();
        const display = this.display();
        if (display) {
            // instant() returns the key itself when no translation exists;
            // fall back to the built-in humanized label in that case.
            const key = `categories.${display.primary}`;
            const translated = this.translate?.instant(key);
            return translated && translated !== key ? translated : display.label;
        }
        const token = this.category();
        return token ? formatPfcLabel(token) : '—';
    });

    /** Humanized detailed token for the title attr (null → no attribute). */
    protected readonly titleText = computed(() => {
        if (!this.detailedInTitle()) return null;
        const token = this.category();
        const display = this.display();
        if (!token || !display || token === display.primary) return null;
        return formatPfcLabel(token);
    });

    constructor() {
        if (this.translate) {
            const bump = () => this.i18nVersion.update(v => v + 1);
            const subs = [
                this.translate.onLangChange.subscribe(bump),
                this.translate.onTranslationChange.subscribe(bump),
                this.translate.onDefaultLangChange.subscribe(bump),
            ];
            this.destroyRef.onDestroy(() => subs.forEach(s => s.unsubscribe()));
        }
    }
}
