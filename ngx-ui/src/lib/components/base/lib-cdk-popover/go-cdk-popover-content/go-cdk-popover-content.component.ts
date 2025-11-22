import {
    OnDestroy,
    TemplateRef,
    ViewContainerRef,
    Component,
    ViewChild,
    ChangeDetectionStrategy,
    ViewEncapsulation,
    ChangeDetectorRef,
    Type,
    ComponentRef,
    Injector,
    AfterViewInit,
    ElementRef,
    input,
    inject,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Subject } from 'rxjs';
import { A11yModule } from '@angular/cdk/a11y';
import { OverlayModule } from '@angular/cdk/overlay';
import { PortalModule } from '@angular/cdk/portal';
import { TranslatePipe } from '@ngx-translate/core';

export type PopoverPosition =
    | 'above'
    | 'below'
    | 'before'
    | 'after'
    | 'left'
    | 'right';
export type PopoverTrigger = 'hover' | 'click' | 'manual';
export type PopoverScrollStrategy = 'close' | 'reposition' | 'noop' | 'block';

@Component({
    selector: 'lib-cdk-popover-content',
    imports: [
        NgTemplateOutlet,
        A11yModule,
        OverlayModule,
        PortalModule,
        TranslatePipe,
    ],
    templateUrl: 'go-cdk-popover-content.component.html',
    styleUrls: ['go-cdk-popover-content.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
})
export class GoCdkPopoverContentComponent<T = unknown>
    implements AfterViewInit, OnDestroy
{
    @ViewChild('componentTemplate', { read: ViewContainerRef, static: true })
    private componentViewContainer!: ViewContainerRef;
    @ViewChild('popoverPanel', { static: true })
    private popoverPanel!: ElementRef<HTMLElement>;
    private componentRef?: ComponentRef<T>;
    private destroyed$: Subject<void> = new Subject<void>();
    private resolvedBg!: string;
    private resolvedFg!: string;
    private cdr = inject(ChangeDetectorRef);
    private injector = inject(Injector);

    public closed = new Subject<void>();
    public defaultBgColor = '#545454';

    contentTemplate = input<TemplateRef<unknown> | undefined>();
    contentText = input<string | undefined>();
    contentComponent = input<Type<T> | undefined>();
    context = input<Record<string, unknown>>({});
    panelClass = input<string>('');
    title = input<string | undefined>();
    showCloseButton = input<boolean>(false);
    closeButtonAriaLabel = input<string>('Close popover');
    id = input<string | undefined>();
    isVisible = input<boolean>(true);
    showArrow = input<boolean>(false);
    arrowPosition = input<string>('');
    bgColor = input<string | undefined>();
    isClickTriggered = input<boolean>(false);
    isInteractive = input<boolean>(false);
    shouldTrapFocus = input<boolean>(false);
    shadow = input<boolean>(false);
    maxContentHeight = input<number | string | undefined>();
    role = input<'tooltip' | 'dialog'>('tooltip');
    ariaModal = input<boolean>(false);
    ariaLabel = input<string | undefined>();
    animate = input<boolean>(true);

    public close() {
        this.closed.next();
    }

    public async animateOut(): Promise<void> {
        // Always return immediately for instant close (no exit animation)
        // Entrance animation is still applied via ngAfterViewInit
        return Promise.resolve();
    }

    public updateContent() {
        this.cdr.markForCheck();
    }

    public ngOnDestroy() {
        if (this.componentRef) {
            this.componentRef.destroy();
        }
        this.closed.complete();
        this.destroyed$.next();
        this.destroyed$.complete();
    }

    public ngAfterViewInit() {
        this.createComponent();

        // For tooltip role (hover tooltips), use inverse surface colors like Material
        // For dialog role (click popovers/menus), use surface-container-high for theme consistency
        const isTooltipStyle = this.role() === 'tooltip';
        const bgColorToUse = isTooltipStyle
            ? 'var(--mat-sys-inverse-surface, #2d3131)'
            : (this.bgColor() ?? 'var(--mat-sys-surface-container-high, #e6e9e7)');

        this.resolvedBg = this.resolveCssColor(bgColorToUse);
        this.resolvedFg = isTooltipStyle
            ? this.resolveCssColor('var(--mat-sys-inverse-on-surface, #eff1f0)')
            : this.pickTextColor(this.resolvedBg);

        const el = this.popoverPanel.nativeElement;
        el.style.setProperty('--go-cdk-popover-bg-runtime', this.resolvedBg);
        el.style.color = this.resolvedFg;
        this.applyMaxHeightVar();

        // Apply enter animation
        if (this.animate()) {
            // Use microtask to ensure the element is fully rendered before animating
            queueMicrotask(() => {
                el.classList.add('popover-enter');
            });
        }

        this.cdr.markForCheck();
    }

    private createComponent() {
        if (!this.contentComponent() || this.componentRef) return;
        this.componentRef = this.componentViewContainer.createComponent<T>(
            this.contentComponent() as Type<T>,
            { injector: this.injector },
        );
        this.cdr.markForCheck();
    }

    private resolveCssColor(raw: string): string {
        if (!raw) {
            return this.defaultBgColor;
        }

        // For non-CSS variables, compute the actual color value
        if (!raw.startsWith('var(')) {
            return this.computeActualColor(raw.trim());
        }

        // CSS Var - parse "var(--token)" or "var(--token, fallback)"
        const content = raw.slice(4, -1).trim(); // Remove "var(" and ")"
        const [varName, fallback] = content.split(',').map(s => s.trim());

        // Try to resolve the CSS variable from multiple sources
        // 1. First try the popover panel element itself
        const host = this.popoverPanel.nativeElement;
        let fromCss = getComputedStyle(host).getPropertyValue(varName).trim();

        // 2. If not found, try document root (where Material theme vars are usually defined)
        if (!fromCss) {
            fromCss = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
        }

        if (fromCss) {
            // Compute the actual color value (handles light-dark(), color-mix(), etc.)
            return this.computeActualColor(fromCss);
        }

        // If variable doesn't exist, use fallback or default
        if (fallback) {
            // Recursively resolve in case fallback is also a CSS var
            return this.resolveCssColor(fallback);
        }

        return this.defaultBgColor;
    }

    /**
     * Compute the actual rendered color value
     * Handles CSS functions like light-dark(), color-mix(), etc.
     */
    private computeActualColor(color: string): string {
        // Use the popover panel itself to compute the color
        // This ensures it has the correct color-scheme context
        const host = this.popoverPanel.nativeElement;

        // Temporarily set the background color
        const originalBg = host.style.backgroundColor;
        host.style.backgroundColor = color;

        // Get the computed value
        const computed = getComputedStyle(host).backgroundColor;

        // Restore original background
        if (originalBg) {
            host.style.backgroundColor = originalBg;
        } else {
            host.style.removeProperty('background-color');
        }

        return computed || this.defaultBgColor;
    }

    /**
     * Parse a CSS color string to RGB values
     */
    private parseColor(
        color: string,
    ): { r: number; g: number; b: number } | null {
        // Create a temporary element to let the browser parse the color
        const temp = document.createElement('div');
        temp.style.color = color;
        document.body.appendChild(temp);
        const computed = getComputedStyle(temp).color;
        document.body.removeChild(temp);

        // Parse rgb/rgba format: "rgb(r, g, b)" or "rgba(r, g, b, a)"
        const match = computed.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (match) {
            return {
                r: parseInt(match[1], 10),
                g: parseInt(match[2], 10),
                b: parseInt(match[3], 10),
            };
        }
        return null;
    }

    /**
     * Calculate relative luminance according to WCAG
     * https://www.w3.org/TR/WCAG20/#relativeluminancedef
     */
    private getLuminance(r: number, g: number, b: number): number {
        const [rs, gs, bs] = [r, g, b].map(c => {
            const val = c / 255;
            return val <= 0.03928
                ? val / 12.92
                : Math.pow((val + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
    }

    /**
     * Calculate contrast ratio between two colors
     * https://www.w3.org/TR/WCAG20/#contrast-ratiodef
     */
    private getContrastRatio(
        color1: { r: number; g: number; b: number },
        color2: { r: number; g: number; b: number },
    ): number {
        const lum1 = this.getLuminance(color1.r, color1.g, color1.b);
        const lum2 = this.getLuminance(color2.r, color2.g, color2.b);
        const lighter = Math.max(lum1, lum2);
        const darker = Math.min(lum1, lum2);
        return (lighter + 0.05) / (darker + 0.05);
    }

    /**
     * Determine if a color is light based on luminance
     */
    private isLight(color: { r: number; g: number; b: number }): boolean {
        const luminance = this.getLuminance(color.r, color.g, color.b);
        return luminance > 0.5;
    }

    private pickTextColor(bg: string): string {
        const lightText =
            getComputedStyle(document.documentElement)
                .getPropertyValue('--color-off-white')
                .trim() || '#f7f7f7';
        const darkText =
            getComputedStyle(document.documentElement)
                .getPropertyValue('--color-emperor')
                .trim() || '#545454';

        const bgColor = this.parseColor(bg);
        const lightColor = this.parseColor(lightText);
        const darkColor = this.parseColor(darkText);

        if (!bgColor || !lightColor || !darkColor) {
            // Fallback if parsing fails
            return darkText;
        }

        // Calculate contrast ratios
        const lightContrast = this.getContrastRatio(bgColor, lightColor);
        const darkContrast = this.getContrastRatio(bgColor, darkColor);

        // Pick the color with better contrast
        const best = lightContrast >= darkContrast ? lightText : darkText;
        const bestColor =
            lightContrast >= darkContrast ? lightColor : darkColor;
        const bestContrast = Math.max(lightContrast, darkContrast);

        // Ensure AA compliance (≥ 4.5:1 for normal text)
        if (bestContrast < 4.5) {
            return this.isLight(bgColor) ? '#000' : '#fff';
        }

        return best;
    }

    private toCssSize(v?: number | string | null): string | null {
        if (v == null || v === '') return null;
        if (typeof v === 'number') {
            return `${v}px`;
        }
        const stringValue = v.toString().trim();
        if (/^\d+(\.\d+)?$/.test(stringValue)) {
            return `${stringValue}px`;
        }
        return stringValue;
    }

    private applyMaxHeightVar() {
        const el = this.popoverPanel.nativeElement;
        const val = this.toCssSize(this.maxContentHeight());
        if (val) {
            el.style.setProperty('--go-cdk-popover-max-h', val);
            el.classList.add('has-scroll-cap');
        } else {
            el.style.removeProperty('--go-cdk-popover-max-h');
            el.classList.remove('has-scroll-cap');
        }
    }
}
