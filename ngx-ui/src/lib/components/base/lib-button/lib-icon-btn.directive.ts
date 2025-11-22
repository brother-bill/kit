import {
    Directive,
    ElementRef,
    Renderer2,
    inject,
    effect,
    isDevMode,
    OnDestroy,
    afterNextRender,
} from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatTooltip } from '@angular/material/tooltip';
import { LIB_BUTTON_CONFIG } from './lib-button.config';

/**
 * Directive that ensures icon buttons have proper accessibility attributes.
 * Inspired by Oblique's ObIconButtonDirective.
 *
 * ⚠️ **IMPORTANT: This directive is automatically applied via hostDirectives.**
 * You should NEVER use this directive directly. Instead, use `libBtn`:
 *
 * @example
 * ```html
 * <!-- ✅ CORRECT: Use libBtn (this directive is auto-applied) -->
 * <button mat-icon-button libBtn matTooltip="Delete">
 *   <mat-icon>delete</mat-icon>
 * </button>
 *
 * <!-- ❌ WRONG: Don't use libIconBtn directly -->
 * <button mat-icon-button libIconBtn matTooltip="Delete">
 *   <mat-icon>delete</mat-icon>
 * </button>
 * ```
 *
 * Features:
 * - Automatically detects icon buttons (MatIconButton)
 * - Validates presence of accessible text (aria-label, aria-labelledby, or tooltip)
 * - Adapts aria-labelledby from tooltip's aria-describedby
 * - Provides development-time warnings for accessibility issues
 *
 * @internal This directive is applied automatically via hostDirectives
 */
@Directive({
    // Note: Selector is defined but not meant for direct use
    selector: '[libIconBtn]',
    standalone: true,
})
export class LibIconBtnDirective implements OnDestroy {
    private readonly isIconButton = Boolean(
        inject(MatIconButton, { optional: true })
    );
    private readonly hasTooltip = Boolean(
        inject(MatTooltip, { optional: true })
    );
    private readonly renderer = inject(Renderer2);
    private readonly element = inject(ElementRef<HTMLButtonElement>);
    private readonly config = inject(LIB_BUTTON_CONFIG, { optional: true });

    private observer?: MutationObserver;

    constructor() {
        if (this.isIconButton) {
            this.ensureAccessibleText(this.element.nativeElement);
        }
    }

    /**
     * Ensures the icon button has accessible text.
     * Either through aria-label, aria-labelledby, or tooltip.
     */
    private ensureAccessibleText(button: HTMLButtonElement): void {
        const enforceTooltips =
            this.config?.enforceIconButtonTooltips ?? true;

        if (this.hasTooltip) {
            this.observeAriaDescribedbyChange(button);
        } else if (enforceTooltips && isDevMode()) {
            // Check after render for aria-label/aria-labelledby
            afterNextRender(() => {
                const hasAriaLabel = button.hasAttribute('aria-label');
                const hasAriaLabelledby =
                    button.hasAttribute('aria-labelledby');
                const a11yMode = this.config?.a11yMode ?? 'warn';

                if (!hasAriaLabel && !hasAriaLabelledby && a11yMode !== 'off') {
                    const message =
                        'Icon button lacks accessible text. Consider adding a tooltip (matTooltip), aria-label, or aria-labelledby for improved usability and accessibility.';

                    if (a11yMode === 'strict') {
                        console.error('[lib-icon-btn]', message, button);
                        // Apply visual indicator
                        this.renderer.setStyle(
                            button,
                            'outline',
                            '2px solid red'
                        );
                        this.renderer.setStyle(
                            button,
                            'outline-offset',
                            '2px'
                        );
                    } else {
                        console.warn('[lib-icon-btn]', message, button);
                    }
                }
            });
        }
    }

    /**
     * Observes changes to aria-describedby attribute (set by MatTooltip)
     * and adapts it to aria-labelledby for better accessibility.
     *
     * This follows Material Design accessibility best practices where
     * tooltips on icon buttons should be used as the primary label.
     */
    private observeAriaDescribedbyChange(button: HTMLButtonElement): void {
        this.observer = new MutationObserver((mutations) => {
            const mutation = mutations
                .map(() => button.getAttribute('aria-describedby'))
                .find((aria) => aria?.includes('cdk-describedby-message'));

            if (mutation) {
                this.observer?.disconnect();
                this.adaptAriaAttributes(mutation);
            }
        });

        this.observer.observe(button, {
            attributeFilter: ['aria-describedby'],
        });
    }

    /**
     * Adapts aria-describedby to aria-labelledby for better screen reader support.
     *
     * When a tooltip is present, it should be the primary label for the button,
     * not just a description.
     */
    private adaptAriaAttributes(ids: string): void {
        const target = ids
            .split(' ')
            .find((id) => id.startsWith('cdk-describedby-message'));

        if (!target) return;

        // Set aria-labelledby to the tooltip element
        this.renderer.setAttribute(
            this.element.nativeElement,
            'aria-labelledby',
            target
        );

        // If target is the only ID, remove aria-describedby
        // Otherwise, keep other IDs in aria-describedby
        if (target === ids) {
            this.renderer.removeAttribute(
                this.element.nativeElement,
                'aria-describedby'
            );
        } else {
            this.renderer.setAttribute(
                this.element.nativeElement,
                'aria-describedby',
                ids.replace(target, '').trim()
            );
        }
    }

    ngOnDestroy(): void {
        this.observer?.disconnect();
    }
}
