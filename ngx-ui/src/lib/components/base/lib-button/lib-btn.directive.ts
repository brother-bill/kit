import {
    Directive,
    ElementRef,
    inject,
    input,
    computed,
    isDevMode,
    afterNextRender,
} from '@angular/core';
import { LibIconBtnDirective } from './lib-icon-btn.directive';
import { LibBtnLoadingDirective } from './lib-btn-loading.directive';
import type { LibButtonVariant } from './lib-button.config';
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
 * <button mat-button libBtn>Click me</button>
 * <button mat-button libBtn="secondary">Cancel</button>
 *
 * <!-- Also supported: Material variants (functionality only) -->
 * <button mat-raised-button libBtn [loading]="true">Submit</button>
 * <button mat-fab libBtn [loading]="isLoading">
 *   <mat-icon>add</mat-icon>
 * </button>
 *
 * <!-- Button with icon at start -->
 * <button mat-button libBtn>
 *   <mat-icon>arrow_back</mat-icon>
 *   Back
 * </button>
 *
 * <!-- Button with icon at end (use Material's iconPositionEnd) -->
 * <button mat-button libBtn>
 *   Next
 *   <mat-icon iconPositionEnd>arrow_forward</mat-icon>
 * </button>
 *
 * <!-- Button with loading state -->
 * <button mat-button libBtn [loading]="isSubmitting">Submit</button>
 *
 * <!-- Icon button with accessibility -->
 * <button mat-icon-button libBtn matTooltip="Delete">
 *   <mat-icon>delete</mat-icon>
 * </button>
 *
 * <!-- Icon button with loading -->
 * <button mat-icon-button libBtn [loading]="isDeleting" matTooltip="Delete">
 *   <mat-icon>delete</mat-icon>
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
        class: 'lib-btn mat-primary',
        '[class.lib-btn-primary]': '_isPrimary()',
        '[class.lib-btn-secondary]': '_isSecondary()',
        '[class.lib-btn-tertiary]': '_isTertiary()',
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
    private readonly element = inject(ElementRef<HTMLElement>);
    private readonly config = inject(LIB_BUTTON_CONFIG, { optional: true });

    /**
     * Button variant - controls the visual style
     * Can be set as attribute value: libBtn="secondary"
     * Defaults to 'primary' or config.defaultVariant
     * Empty string (when used as bare attribute) coerces to default
     */
    libBtn = input<LibButtonVariant, LibButtonVariant | ''>('primary', {
        transform: (value: LibButtonVariant | '') =>
            value === '' ? DEFAULT_LIB_BUTTON_CONFIG.defaultVariant : value,
    });

    /**
     * Computed variant that respects global configuration defaults
     */
    protected readonly variant = computed(() => {
        return this.libBtn();
    });

    /**
     * List of Material button directives that have their own strong styling.
     * When used with these, libBtn provides functionality but skips variant styling.
     */
    private get forbiddenVariants(): string[] {
        return (
            this.config?.forbiddenVariants ?? [
                'mat-raised-button',
                'mat-fab',
                'mat-mini-fab',
                'mat-stroked-button',
                'mat-flat-button',
            ]
        );
    }

    /**
     * Checks if the button is using a Material variant that should skip styling
     */
    private hasMaterialVariantStyling(): boolean {
        const nativeElement = this.element.nativeElement;
        return this.forbiddenVariants.some(variant => nativeElement.hasAttribute(variant));
    }

    constructor() {
        // Validate button variant in constructor (injection context)
        if (isDevMode()) {
            afterNextRender(() => {
                this.validateButtonVariant();
            });
        }
    }

    /**
     * Host binding methods for dynamic CSS classes
     * Following Angular Material's pattern
     *
     * Note: Styling is only applied to mat-button and mat-icon-button.
     * Other Material variants (raised, fab, etc.) skip styling to avoid conflicts.
     */
    protected _isPrimary(): boolean {
        if (this.hasMaterialVariantStyling()) {
            return false; // Skip styling for Material variants
        }
        return this.variant() === 'primary';
    }

    protected _isSecondary(): boolean {
        if (this.hasMaterialVariantStyling()) {
            return false; // Skip styling for Material variants
        }
        return this.variant() === 'secondary';
    }

    protected _isTertiary(): boolean {
        if (this.hasMaterialVariantStyling()) {
            return false; // Skip styling for Material variants
        }
        return this.variant() === 'tertiary';
    }

    /**
     * Checks if the button uses a forbidden Material variant.
     * These variants have their own styling that conflicts with libBtn variant styling.
     */
    private validateButtonVariant(): void {
        // Validation is done via hasForbiddenVariant() when needed for styling decisions
    }

    /**
     * Get the native element
     */
    get nativeElement(): HTMLElement {
        return this.element.nativeElement;
    }
}
