import { Directive, ElementRef, afterRenderEffect, booleanAttribute, inject, input } from '@angular/core';
import { AriaDescriber } from '@angular/cdk/a11y';
import { LibToolTipDirective } from '../../base/lib-tooltip/lib-tooltip.directive';
import { LibGameButtonDirective } from '../lib-game-button/lib-game-button.directive';

/**
 * One button of a `lib-game-action-bar`: a square `libGameBtn` (secondary)
 * holding an icon, at least 44×44 CSS px (`--lib-game-action-bar-item-min`,
 * which a host inside a CSS-zoomed box restates as 44 REAL px).
 *
 * - **`label` is its name, said and shown**: it is the button's
 *   `aria-label` AND its `libTooltip`, so a screen reader and a sighted
 *   player read the same word, and the tooltip adds no duplicate
 *   description (the CDK skips one that equals the label).
 * - **The icon is projected**: an `<img alt="">` the app supplies (a
 *   pixel-art PNG is drawn pixelated) or a `lib-icon`. Give it an empty
 *   `alt`: the label already names the button.
 * - **A toggle** binds `[pressed]`, which becomes `aria-pressed` (and the
 *   game button's selected look). Leave it unset on a plain action.
 * - **Disabled**: native `disabled`, or `aria-disabled="true"` to keep it
 *   readable; the bar's roving focus skips both.
 *
 * It already is a `libGameBtn` and a tooltip trigger (host directives) and
 * a roving toolbar item (the `libRovingToolbarItem` attribute, which is what
 * `LibRovingToolbarDirective` queries), so do not add `libGameBtn`,
 * `libTooltip` or `libRovingToolbarItem` to it too.
 *
 * @example
 * ```html
 * <button libGameActionBarItem label="Rotate" (click)="rotate()">
 *   <img src="icons/rotate.png" alt="" />
 * </button>
 * <button libGameActionBarItem label="Lock" [pressed]="locked()" (click)="toggleLock()">
 *   <lib-icon name="lock" />
 * </button>
 * ```
 */
@Directive({
    selector: 'button[libGameActionBarItem]',
    standalone: true,
    exportAs: 'libGameActionBarItem',
    hostDirectives: [
        LibGameButtonDirective,
        {
            directive: LibToolTipDirective,
            inputs: ['libTooltip: label', 'libTooltipPosition: tooltipPosition'],
        },
    ],
    host: {
        class: 'lib-game-action-bar__item',
        libRovingToolbarItem: '',
        // Over the game button's own `primary` default: host bindings of
        // the element's directive apply after its host directives'.
        '[attr.data-variant]': '"secondary"',
        '[attr.aria-label]': 'tooltip.libTooltip() || null',
        '[attr.aria-pressed]': 'pressed() === null ? null : pressed()',
    },
})
export class LibGameActionBarItemDirective {
    /** The tooltip host directive, whose `label` input is also the accessible name. */
    protected readonly tooltip = inject(LibToolTipDirective, { self: true });

    /** The button element. */
    readonly element: HTMLButtonElement = inject<ElementRef<HTMLButtonElement>>(ElementRef).nativeElement;

    /** A toggle's state (`aria-pressed`); `null`, the default, for a plain action. */
    readonly pressed = input<boolean | null, unknown>(null, {
        transform: (value: unknown) => (value === null || value === undefined ? null : booleanAttribute(value)),
    });

    constructor() {
        // The tooltip describes its host with its message, unless that is
        // already the host's aria-label (the CDK skips a description that
        // repeats the name). Its effect runs before this directive's
        // aria-label binding lands, so it describes anyway, and a screen
        // reader would say the label twice. After render the label is in
        // place: drop that description. (A second removal is a no-op, so
        // the tooltip's own cleanup stays safe.)
        const describer = inject(AriaDescriber);
        afterRenderEffect(() => {
            const label = this.tooltip.libTooltip();
            if (label && this.element.getAttribute('aria-label') === label) {
                describer.removeDescription(this.element, label);
            }
        });
    }

    /** Can focus land on it? (The roving toolbar's own rule: not `disabled`, not `aria-disabled`, not hidden.) */
    isEnabled(): boolean {
        const el = this.element;
        return (
            !el.hasAttribute('disabled') &&
            el.getAttribute('aria-disabled') !== 'true' &&
            el.closest('[hidden]') === null
        );
    }
}
