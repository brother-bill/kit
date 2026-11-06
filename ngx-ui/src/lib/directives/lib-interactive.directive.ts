import { Directive, ElementRef, inject, input, effect } from '@angular/core';
import { LibKeyActivation, isActivationKey } from '../a11y/lib-key-activation';

/**
 * Directive that makes custom elements keyboard accessible and adds consistent focus styling.
 *
 * Use this for custom interactive elements that aren't standard buttons or lib-ui components.
 * It handles:
 * - Adding tabindex="0" for keyboard focusability
 * - Adding role="button" (configurable)
 * - Enter and Space trigger click by the button pattern's rule
 *   (`LibKeyActivation`): Enter on keydown, Space on keyup, never on
 *   auto-repeat, exactly as a native `<button>` does
 * - Consistent focus-visible outline styling
 *
 * Usage:
 * ```html
 * <div libInteractive (click)="doSomething()">Click me</div>
 * <div libInteractive role="link" (click)="navigate()">Go somewhere</div>
 * <div libInteractive [disabled]="isDisabled" (click)="doSomething()">Maybe click</div>
 * ```
 */
@Directive({
    selector: '[libInteractive]',
    standalone: true,
    host: {
        '[attr.tabindex]': 'disabled() ? -1 : (tabindex() ?? 0)',
        '[attr.role]': 'role() ?? "button"',
        '[attr.aria-disabled]': 'disabled() || null',
        '[class.lib-interactive]': 'true',
        '[class.lib-interactive--disabled]': 'disabled()',
        '(keydown)': 'onKeydown($event)',
        '(keyup)': 'onKeyup($event)',
        '(blur)': 'activation.cancel()',
    },
})
export class LibInteractiveDirective {
    /** Whether the element is disabled */
    readonly disabled = input<boolean>(false);

    /** Custom tabindex (defaults to 0) */
    readonly tabindex = input<number>();

    /** ARIA role (defaults to "button") */
    readonly role = input<string>();

    private elementRef = inject(ElementRef<HTMLElement>);

    constructor() {
        // Add focus-visible styles via a style element (only once per document)
        effect(() => {
            this.ensureGlobalStyles();
        });
    }

    /** The button pattern's key rule; `blur` cancels a Space still down. */
    protected readonly activation = new LibKeyActivation();

    /** Enter clicks now; Space arms the keyup (its default, a page scroll, is cancelled). */
    onKeydown(event: KeyboardEvent): void {
        if (!isActivationKey(event)) return;
        // A native control inside the host activates itself
        if (this.isNativeInteractive(event.target as HTMLElement)) return;
        event.preventDefault();
        if (this.disabled()) return;
        if (this.activation.keydown(event)) this.elementRef.nativeElement.click();
    }

    /** Space clicks on its keyup, when its keydown was this element's. */
    onKeyup(event: KeyboardEvent): void {
        if (event.key !== ' ') return;
        if (this.isNativeInteractive(event.target as HTMLElement)) return;
        if (this.activation.keyup(event) && !this.disabled()) this.elementRef.nativeElement.click();
    }

    /** Check if element is natively interactive (button, input, etc.) */
    private isNativeInteractive(element: HTMLElement): boolean {
        const tagName = element.tagName.toLowerCase();
        return ['button', 'input', 'select', 'textarea', 'a'].includes(tagName);
    }

    /** Ensure global focus styles are added to the document */
    private ensureGlobalStyles(): void {
        const styleId = 'lib-interactive-styles';
        if (document.getElementById(styleId)) {
            return;
        }

        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = `
            .lib-interactive {
                cursor: pointer;
                -webkit-tap-highlight-color: transparent;
            }

            .lib-interactive:focus {
                outline: none;
            }

            .lib-interactive:focus-visible {
                outline: 2px solid var(--ui-primary, #6750a4);
                outline-offset: 2px;
            }

            .lib-interactive--disabled {
                cursor: not-allowed;
                opacity: 0.5;
                pointer-events: none;
            }
        `;
        document.head.appendChild(style);
    }
}
