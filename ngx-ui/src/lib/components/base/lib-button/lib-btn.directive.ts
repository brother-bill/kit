import { Directive, inject, input } from '@angular/core';
import { LibButtonBaseDirective } from './lib-button-base.directive';
import { LibIconBtnDirective } from './lib-icon-btn.directive';
import { LibBtnLoadingDirective } from './lib-btn-loading.directive';
import type {
    LibButtonVariant,
    LibButtonAppearance,
    LibButtonSize,
} from './lib-button.config';
import { LIB_BUTTON_CONFIG, DEFAULT_LIB_BUTTON_CONFIG } from './lib-button.config';

/**
 * Directive that applies variant styling, loading state, and accessibility
 * validation to `<button>` elements. Inspired by Oblique's ObButtonDirective.
 *
 * Features:
 * - Applies variant-specific styling (primary, secondary, tertiary)
 * - Loading state management for ALL button types
 * - Accessibility validation for ALL button types
 * - Icon button accessibility via hostDirectives
 * - Respects global configuration
 * - Extends `LibButtonBaseDirective`, the base it shares with `libGameBtn`:
 *   `type` is an input there, and unset it stays the element's native
 *   default (`submit` inside a form), as on a plain `<button>`
 *
 * Usage:
 * ```html
 * <button appearance="text" libBtn>Click me</button>
 * <button appearance="text" libBtn="secondary">Cancel</button>
 * <button appearance="elevated" libBtn [loading]="true">Submit</button>
 * <button appearance="fab" libBtn [loading]="isLoading">
 *   <lib-icon name="add" />
 * </button>
 *
 * <!-- Button with icon at start -->
 * <button appearance="text" libBtn>
 *   <lib-icon name="arrow_back" />
 *   Back
 * </button>
 *
 * <!-- Button with icon at end -->
 * <button appearance="text" libBtn>
 *   Next
 *   <lib-icon name="arrow_forward" />
 * </button>
 *
 * <!-- Button with loading state -->
 * <button appearance="text" libBtn [loading]="isSubmitting">Submit</button>
 *
 * <!-- Icon button with accessibility -->
 * <button appearance="icon" libBtn libTooltip="Delete">
 *   <lib-icon name="delete" />
 * </button>
 *
 * <!-- Icon button with loading -->
 * <button appearance="icon" libBtn [loading]="isDeleting" libTooltip="Delete">
 *   <lib-icon name="delete" />
 * </button>
 * ```
 *
 * Host Directives (Automatically Applied):
 * - LibIconBtnDirective: Accessibility for icon buttons
 * - LibBtnLoadingDirective: Loading state management
 *
 * @example
 * ```ts
 * // Configure globally
 * providers: [
 *   provideLibButtonConfig({
 *     defaultVariant: 'secondary',
 *     loadingDefaults: { diameter: 20 }
 *   })
 * ]
 * ```
 */
@Directive({
    selector: '[libBtn]',
    standalone: true,
    exportAs: 'libBtn',
    host: {
        class: 'lib-btn',
        '[class.lib-btn--primary]': "libBtn() === 'primary'",
        '[class.lib-btn--secondary]': "libBtn() === 'secondary'",
        '[class.lib-btn--tertiary]': "libBtn() === 'tertiary'",
        '[class.lib-btn--warn]': "libBtn() === 'warn'",
        '[class.lib-btn--neutral]': "libBtn() === 'neutral'",
        '[class.lib-btn--text]': "appearance() === 'text'",
        '[class.lib-btn--filled]': "appearance() === 'filled'",
        '[class.lib-btn--outlined]': "appearance() === 'outlined'",
        '[class.lib-btn--elevated]': "appearance() === 'elevated'",
        '[class.lib-btn--tonal]': "appearance() === 'tonal'",
        '[class.lib-btn--icon]': "appearance() === 'icon'",
        '[class.lib-btn--fab]': "appearance() === 'fab'",
        '[class.lib-btn--mini-fab]': "appearance() === 'mini-fab'",
        '[class.lib-btn--sm]': "size() === 'sm'",
    },
    hostDirectives: [
        LibIconBtnDirective,
        {
            directive: LibBtnLoadingDirective,
            inputs: ['loading', 'loadingDiameter', 'loadingLabel'],
        },
    ],
})
export class LibBtnDirective extends LibButtonBaseDirective {
    protected override readonly defaultType = null;

    private readonly config = inject(LIB_BUTTON_CONFIG, { optional: true });

    /**
     * Button colour intent. Set as the attribute value: `libBtn="secondary"`.
     * Bare `libBtn` coerces to the configured default ('primary').
     */
    libBtn = input<LibButtonVariant, LibButtonVariant | ''>(
        DEFAULT_LIB_BUTTON_CONFIG.defaultVariant,
        {
            transform: (value: LibButtonVariant | '') =>
                value === ''
                    ? (this.config?.defaultVariant ?? DEFAULT_LIB_BUTTON_CONFIG.defaultVariant)
                    : value,
        },
    );

    /**
     * Visual appearance: text, filled, outlined, elevated, tonal, icon, fab, mini-fab.
     */
    appearance = input<LibButtonAppearance>('text');

    /**
     * Density. `sm` shrinks the control for dense surfaces (a table row, a card
     * footer, an admin toolbar) where the default 40px height dominates the row
     * it sits in. Orthogonal to `libBtn` and `appearance` — a small button is
     * still whatever colour and appearance you asked for.
     */
    size = input<LibButtonSize>('md');
}
