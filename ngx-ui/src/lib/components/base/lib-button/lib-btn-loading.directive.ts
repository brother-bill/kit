import {
    Directive,
    ElementRef,
    Renderer2,
    inject,
    input,
    effect,
    ViewContainerRef,
    createComponent,
    ComponentRef,
    EnvironmentInjector,
    OnDestroy,
} from '@angular/core';
import {
    MatProgressSpinner,
    MatProgressSpinnerModule,
} from '@angular/material/progress-spinner';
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
 * <button mat-button libBtn [loading]="isSubmitting">
 *   Submit
 * </button>
 *
 * <!-- ✅ Icon button with loading -->
 * <button mat-icon-button libBtn [loading]="isDeleting" matTooltip="Delete">
 *   <mat-icon>delete</mat-icon>
 * </button>
 *
 * <!-- ❌ WRONG: Don't use this directive directly -->
 * <button mat-button libBtnLoading [loading]="isSubmitting">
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

    private spinnerRef?: ComponentRef<MatProgressSpinner>;
    private originalDisabled?: boolean;

    constructor() {
        // Watch for loading changes
        effect(() => {
            const isLoading = this.loading();
            if (isLoading) {
                this.showLoading();
            } else {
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
            const originalLabel = nativeElement.getAttribute('aria-label');
            if (originalLabel) {
                nativeElement.setAttribute(
                    'data-original-aria-label',
                    originalLabel
                );
            }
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

        // Restore original aria-label if it was changed
        const originalLabel = nativeElement.getAttribute(
            'data-original-aria-label'
        );
        if (originalLabel) {
            this.renderer.setAttribute(
                nativeElement,
                'aria-label',
                originalLabel
            );
            nativeElement.removeAttribute('data-original-aria-label');
        }

        // Destroy spinner
        this.destroySpinner();
    }

    private createSpinner(): void {
        // Create spinner component
        this.spinnerRef = createComponent(MatProgressSpinner, {
            environmentInjector: this.injector,
            elementInjector: this.viewContainerRef.injector,
        });

        // Configure spinner using instance property (required for dynamic components)
        const diameter =
            this.loadingDiameter() ??
            this.config?.loadingDefaults?.diameter ??
            20;
        const strokeWidth = this.config?.loadingDefaults?.strokeWidth ?? 2;

        this.spinnerRef.instance.diameter = diameter;
        this.spinnerRef.instance.strokeWidth = strokeWidth;
        this.spinnerRef.instance.mode = 'indeterminate';

        // Trigger change detection for the dynamically created component
        this.spinnerRef.changeDetectorRef.detectChanges();

        // Add spinner to DOM
        const spinnerElement = this.spinnerRef.location.nativeElement;
        this.renderer.setAttribute(spinnerElement, 'aria-hidden', 'true');
        this.renderer.addClass(spinnerElement, 'lib-btn-spinner');

        // Insert spinner as first child
        const nativeElement = this.element.nativeElement;
        this.renderer.insertBefore(
            nativeElement,
            spinnerElement,
            nativeElement.firstChild
        );

        // Apply loading class to button
        this.renderer.addClass(nativeElement, 'lib-btn-loading');
    }

    private destroySpinner(): void {
        if (this.spinnerRef) {
            this.spinnerRef.destroy();
            this.spinnerRef = undefined;

            // Remove loading class from button
            this.renderer.removeClass(
                this.element.nativeElement,
                'lib-btn-loading'
            );
        }
    }

    ngOnDestroy(): void {
        this.destroySpinner();
    }
}
