import { Directive, ElementRef, inject, input, effect } from '@angular/core';

/**
 * Directive that makes custom elements keyboard accessible and adds consistent focus styling.
 *
 * Use this for custom interactive elements that aren't standard buttons or Material components.
 * It handles:
 * - Adding tabindex="0" for keyboard focusability
 * - Adding role="button" (configurable)
 * - Enter and Space key events to trigger click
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
        '(keydown.enter)': 'onKeydown($event)',
        '(keydown.space)': 'onKeydown($event)',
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

    /** Handle Enter/Space keydown to trigger click */
    onKeydown(event: Event): void {
        if (this.disabled()) {
            event.preventDefault();
            return;
        }

        // Don't interfere if the element is a native interactive element
        const target = event.target as HTMLElement;
        if (this.isNativeInteractive(target)) {
            return;
        }

        event.preventDefault();
        this.elementRef.nativeElement.click();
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
                outline: 2px solid var(--mat-sys-primary, #6750a4);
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
