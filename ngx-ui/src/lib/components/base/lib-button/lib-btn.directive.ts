import { Directive, inject, input } from '@angular/core';
import { LibIconBtnDirective } from './lib-icon-btn.directive';
import { LibBtnLoadingDirective } from './lib-btn-loading.directive';
import type { LibButtonVariant, LibButtonAppearance } from './lib-button.config';
import { LIB_BUTTON_CONFIG, DEFAULT_LIB_BUTTON_CONFIG } from './lib-button.config';

/**
 * Directive that applies functionality and styling to Material buttons.
 * Inspired by Oblique's ObButtonDirective.
 *
 * Features:
 * - Applies variant-specific styling (primary, secondary, tertiary) to mat-button/mat-icon-button
 * - Provides loading state management for ALL button types
 * - Provides accessibility validation for ALL button types
 * - Icon button accessibility via hostDirectives
 * - Respects global configuration
 *
 * Styling Behavior:
 * - mat-button, mat-icon-button: Gets full styling + functionality
 * - mat-raised-button, mat-fab, mat-stroked-button, mat-flat-button: Gets functionality only
 *   (variant styling is skipped to avoid conflicts with Material's built-in styles)
 *
 * Usage:
 * ```html
 * <!-- Recommended: mat-button with variant styling -->
 * <button appearance="text" libBtn>Click me</button>
 * <button appearance="text" libBtn="secondary">Cancel</button>
 *
 * <!-- Also supported: Material variants (functionality only) -->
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
 * <!-- Button with icon at end (use Material's iconPositionEnd) -->
 * <button appearance="text" libBtn>
 *   Next
 *   <lib-icon iconPositionEnd name="arrow_forward" />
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
    },
    hostDirectives: [
        LibIconBtnDirective,
        {
            directive: LibBtnLoadingDirective,
            inputs: ['loading', 'loadingDiameter', 'loadingLabel'],
        },
    ],
})
export class LibBtnDirective {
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
     * Visual appearance. Replaces Material's `mat-*-button` selectors:
     * text=`mat-button`, filled=`mat-flat-button`, outlined=`mat-stroked-button`,
     * elevated=`mat-raised-button`, icon=`mat-icon-button`, fab/mini-fab=`mat-fab`/`mat-mini-fab`.
     */
    appearance = input<LibButtonAppearance>('text');
}
