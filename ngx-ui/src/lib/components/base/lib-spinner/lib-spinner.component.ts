import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ViewEncapsulation,
    computed,
    inject,
    input,
    numberAttribute,
    signal,
} from '@angular/core';
import type { Observable } from 'rxjs';
import { injectOptionalTranslate } from '../../../providers/optional-translate';

/** Translation key for the default accessible name (tt-budget ships it). */
export const LIB_SPINNER_DEFAULT_LABEL_KEY = 'common.loading';

/** English fallback when ngx-translate is absent or lacks the key. */
export const LIB_SPINNER_DEFAULT_LABEL = 'Loading';

/**
 * Indeterminate circular progress spinner. Pure CSS, sized by `diameter` /
 * `strokeWidth`, colored by `currentColor` so it inherits the surrounding text
 * color (ideal inside buttons). For a linear indicator use
 * {@link LibProgressBarComponent} instead.
 *
 * `diameter` is a design px figure, rendered as `max(<px>, <px/16 rem>)` (see
 * styles/_tokens.scss) through the `--lib-spinner-diameter` custom property:
 * the rem term grows the ring with `--lib-ui-scale` and the user's default
 * font, together with the button it sits in, and the px floor keeps today's
 * size at scale 1 in a look whose root is a fraction of the default (material
 * 87.5%, retro 60%). The stroke is a border and stays px.
 *
 * **Accessible name.** A `progressbar` must be named (axe
 * `aria-progressbar-name`, WCAG 4.1.2), so the host is always labelled:
 * by `label` when given, otherwise by the app's ngx-translate
 * `common.loading` when it has the key, otherwise by "Loading". A spinner
 * inside a control that already announces its busy state (as
 * `libBtnLoading` does) is hidden with `aria-hidden="true"` by that control.
 */
@Component({
    selector: 'lib-spinner',
    standalone: true,
    exportAs: 'libSpinner',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <span
            class="lib-spinner__circle"
            [style.--lib-spinner-diameter]="diameterSize()"
            [style.borderWidth.px]="strokeWidth()"></span>
    `,
    styles: `
        lib-spinner {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            line-height: 0;
        }

        .lib-spinner__circle {
            box-sizing: border-box;
            display: block;
            width: var(--lib-spinner-diameter);
            height: var(--lib-spinner-diameter);
            border-radius: 50%;
            border-style: solid;
            border-color: color-mix(in srgb, currentColor 25%, transparent);
            border-top-color: currentColor;
            /* Deliberately not --ui-motion-loops: stopping this ring would
               say "stalled", not "busy". --ui-motion-loop-slowdown halves the
               sweep under reduced motion instead — see styles/_motion.scss. */
            animation: lib-spinner-rotate calc(0.8s * var(--ui-motion-loop-slowdown, 1))
                linear infinite;
        }

        @keyframes lib-spinner-rotate {
            to {
                transform: rotate(360deg);
            }
        }
    `,
    host: {
        role: 'progressbar',
        'aria-busy': 'true',
        '[attr.aria-label]': 'accessibleName()',
    },
})
export class LibSpinnerComponent {
    /** Outer diameter of the spinner in design pixels (rendered as max(px, px/16 rem)). */
    diameter = input(24, { transform: numberAttribute });

    /** The rendered size: today's px as the floor, px/16 rem so it scales with the UI. */
    protected readonly diameterSize = computed(() => {
        const px = this.diameter();
        return `max(${px}px, ${px / 16}rem)`;
    });

    /** Width of the spinner ring stroke in pixels. */
    strokeWidth = input(3, { transform: numberAttribute });

    /** Accessible label. When empty, a translated "Loading" names the spinner. */
    label = input<string>('');

    private readonly translate = injectOptionalTranslate();

    /** Bumped on language change so the translated default recomputes. */
    private readonly i18nVersion = signal(0);

    /** The host's aria-label: never empty, so the progressbar is always named. */
    protected readonly accessibleName = computed(() => {
        const label = this.label();
        if (label) return label;
        this.i18nVersion();
        if (typeof this.translate?.instant !== 'function') return LIB_SPINNER_DEFAULT_LABEL;
        const translated: unknown = this.translate.instant(LIB_SPINNER_DEFAULT_LABEL_KEY);
        return typeof translated === 'string' && translated && translated !== LIB_SPINNER_DEFAULT_LABEL_KEY
            ? translated
            : LIB_SPINNER_DEFAULT_LABEL;
    });

    constructor() {
        if (this.translate) {
            const bump = () => this.i18nVersion.update(v => v + 1);
            // Each stream only if it is there: an app (or its specs) may hand
            // over a TranslateService stand-in with `instant` alone, and a
            // spinner must never be the thing that breaks a page over it.
            const streams: readonly (Partial<Pick<Observable<unknown>, 'subscribe'>> | undefined)[] = [
                this.translate.onLangChange as Observable<unknown> | undefined,
                this.translate.onTranslationChange as Observable<unknown> | undefined,
                this.translate.onDefaultLangChange as Observable<unknown> | undefined,
            ];
            const subs = streams.flatMap(stream =>
                typeof stream?.subscribe === 'function' ? [stream.subscribe(bump)] : [],
            );
            inject(DestroyRef).onDestroy(() => subs.forEach(s => s.unsubscribe()));
        }
    }
}
