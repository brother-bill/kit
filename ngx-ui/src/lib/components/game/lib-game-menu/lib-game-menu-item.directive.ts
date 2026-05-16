import { Directive, ElementRef, inject } from '@angular/core';
import type { FocusableOption, FocusOrigin } from '@angular/cdk/a11y';

/**
 * Per-item directive applied to each menu button. Implements `FocusableOption`
 * so any consumer-driven nav (LibGamepadService actions, focus key managers,
 * etc.) can ask the item for its disabled state and label. Both derive from
 * the host element so authors just use native `[disabled]` and the text
 * content of the button.
 */
@Directive({
    selector: '[libGameMenuItem]',
    standalone: true,
})
export class LibGameMenuItemDirective implements FocusableOption {
    private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

    get disabled(): boolean {
        const el = this.elementRef.nativeElement as HTMLButtonElement;
        return el.disabled === true || el.getAttribute('aria-disabled') === 'true';
    }

    getLabel(): string {
        return this.elementRef.nativeElement.textContent.trim();
    }

    focus(_origin?: FocusOrigin): void {
        this.elementRef.nativeElement.focus();
    }

    get element(): HTMLElement {
        return this.elementRef.nativeElement;
    }
}
