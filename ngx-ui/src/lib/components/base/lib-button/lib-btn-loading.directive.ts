import type { ComponentRef, OnDestroy } from '@angular/core';
import {
    Directive,
    ElementRef,
    Renderer2,
    inject,
    input,
    effect,
    ViewContainerRef,
    createComponent,
    EnvironmentInjector,
} from '@angular/core';
import { LibSpinnerComponent } from '../lib-spinner/lib-spinner.component';
import { LIB_BUTTON_CONFIG } from './lib-button.config';

/**
 * Directive that adds loading state functionality to buttons.
 * Automatically creates and manages a progress spinner when loading.
 *
 * ⚠️ **IMPORTANT: This directive is automatically applied via hostDirectives.**
 * You should NEVER use this directive directly. Instead, use `libBtn` with `[loading]`:
 *
 * @example
 * ```html
 * <!-- ✅ CORRECT: Use libBtn with [loading] -->
 * <button appearance="text" libBtn [loading]="isSubmitting">
 *   Submit
 * </button>
 *
 * <!-- ✅ Icon button with loading -->
 * <button appearance="icon" libBtn [loading]="isDeleting" libTooltip="Delete">
 *   <lib-icon name="delete" />
 * </button>
 *
 * <!-- ❌ WRONG: Don't use this directive directly -->
 * <button libBtn="neutral" appearance="text" libBtnLoading [loading]="isSubmitting">
 *   Submit
 * </button>
 * ```
 *
 * Features:
 * - Dynamically creates/destroys progress spinner
 * - Automatically disables button when loading
 * - Sets aria-busy attribute for accessibility
 * - Respects global loading configuration
 * - Works with all button types (regular, icon, FAB)
 *
 * @internal This directive is applied automatically via hostDirectives
 */
@Directive({
    selector: '[libBtnLoading]',
    standalone: true,
})
export class LibBtnLoadingDirective implements OnDestroy {
    private readonly element = inject(ElementRef<HTMLElement>);
    private readonly renderer = inject(Renderer2);
    private readonly viewContainerRef = inject(ViewContainerRef);
    private readonly injector = inject(EnvironmentInjector);
    private readonly config = inject(LIB_BUTTON_CONFIG, { optional: true });

    /**
     * Loading state - when true, shows spinner and disables button
     */
    loading = input<boolean>(false);

    /**
     * Optional custom loading diameter (overrides global config)
     */
    loadingDiameter = input<number>();

    /**
     * Optional custom loading label for screen readers
     */
    loadingLabel = input<string>();

    private spinnerRef?: ComponentRef<LibSpinnerComponent>;
    private originalDisabled?: boolean;
    private originalAriaLabel: string | null = null;
    private wasLoading = false;

    constructor() {
        // Watch for loading changes. hideLoading() only runs after a real
        // loading phase: the effect's first run (loading=false) must not
        // "restore" state it never saved — removeAttribute('disabled') there
        // clobbers a [disabled] binding that was true at first render.
        effect(() => {
            const isLoading = this.loading();
            if (isLoading) {
                this.wasLoading = true;
                this.showLoading();
            } else if (this.wasLoading) {
                this.wasLoading = false;
                this.hideLoading();
            }
        });
    }

    private showLoading(): void {
        const nativeElement = this.element.nativeElement;

        // Store original disabled state
        this.originalDisabled = (nativeElement as HTMLButtonElement).disabled;

        // Disable button
        this.renderer.setAttribute(nativeElement, 'disabled', 'true');

        // Set aria-busy
        this.renderer.setAttribute(nativeElement, 'aria-busy', 'true');

        // Update aria-label if custom loading label provided
        const customLabel = this.loadingLabel();
        if (customLabel) {
            this.originalAriaLabel = nativeElement.getAttribute('aria-label');
            this.renderer.setAttribute(nativeElement, 'aria-label', customLabel);
        }

        // Create spinner if it doesn't exist
        if (!this.spinnerRef) {
            this.createSpinner();
        }
    }

    private hideLoading(): void {
        const nativeElement = this.element.nativeElement;

        // Restore original disabled state
        if (this.originalDisabled) {
            this.renderer.setAttribute(nativeElement, 'disabled', 'true');
        } else {
            this.renderer.removeAttribute(nativeElement, 'disabled');
        }

        // Remove aria-busy
        this.renderer.removeAttribute(nativeElement, 'aria-busy');

        // Restore original aria-label if we replaced it
        if (this.originalAriaLabel !== null) {
            this.renderer.setAttribute(nativeElement, 'aria-label', this.originalAriaLabel);
            this.originalAriaLabel = null;
        } else if (this.loadingLabel()) {
            // We replaced an absent label with a custom one — clear it on hide
            this.renderer.removeAttribute(nativeElement, 'aria-label');
        }

        // Destroy spinner
        this.destroySpinner();
    }

    private createSpinner(): void {
        // Create spinner component
        this.spinnerRef = createComponent(LibSpinnerComponent, {
            environmentInjector: this.injector,
            elementInjector: this.viewContainerRef.injector,
        });

        // Configure spinner via signal inputs (setInput is required for dynamic components)
        const diameter = this.loadingDiameter() ?? this.config?.loadingDefaults?.diameter ?? 20;
        const strokeWidth = this.config?.loadingDefaults?.strokeWidth ?? 2;

        this.spinnerRef.setInput('diameter', diameter);
        this.spinnerRef.setInput('strokeWidth', strokeWidth);

        // Trigger change detection for the dynamically created component
        this.spinnerRef.changeDetectorRef.detectChanges();

        // Add spinner to DOM
        const spinnerElement = this.spinnerRef.location.nativeElement;
        this.renderer.setAttribute(spinnerElement, 'aria-hidden', 'true');
        this.renderer.addClass(spinnerElement, 'lib-btn-spinner');

        // Insert spinner as first child
        const nativeElement = this.element.nativeElement;
        this.renderer.insertBefore(nativeElement, spinnerElement, nativeElement.firstChild);

        // Apply loading class to button
        this.renderer.addClass(nativeElement, 'lib-btn-loading');
    }

    private destroySpinner(): void {
        if (this.spinnerRef) {
            this.spinnerRef.destroy();
            this.spinnerRef = undefined;

            // Remove loading class from button
            this.renderer.removeClass(this.element.nativeElement, 'lib-btn-loading');
        }
    }

    ngOnDestroy(): void {
        this.destroySpinner();
    }
}
