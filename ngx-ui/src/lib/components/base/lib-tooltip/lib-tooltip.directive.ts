import {
    Directive,
    ElementRef,
    inject,
    input,
    effect,
    ViewContainerRef,
    DestroyRef,
} from '@angular/core';
import type { ConnectedPosition, OverlayRef } from '@angular/cdk/overlay';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { AriaDescriber } from '@angular/cdk/a11y';
import { coerceBooleanProperty, coerceNumberProperty } from '@angular/cdk/coercion';
import type { BooleanInput, NumberInput } from '@angular/cdk/coercion';
import { LibTooltipContentComponent } from './lib-tooltip-content.component';

export type LibTooltipPosition = 'above' | 'below' | 'left' | 'right' | 'before' | 'after';

/** Gap (px) between the trigger and the tooltip bubble. */
const TOOLTIP_OFFSET = 8;

/**
 * Accessible tooltip directive built on CDK Overlay + `AriaDescriber` — no
 * Angular Material dependency. Drop-in replacement for the old `MatTooltip`-backed
 * directive: same `libTooltip*` input names.
 *
 * - Shows on hover and keyboard focus; hides on blur, mouse-leave, or Escape.
 * - Screen-reader text is exposed via `aria-describedby` (always available, not
 *   just while the bubble is visible), satisfying WCAG.
 *
 * @example
 * ```html
 * <button libTooltip="Delete" libTooltipPosition="above">…</button>
 * ```
 */
@Directive({
    selector: '[libTooltip]',
    standalone: true,
    exportAs: 'libTooltip',
    host: {
        '(mouseenter)': 'show()',
        '(mouseleave)': 'hide()',
        '(focus)': 'show()',
        '(blur)': 'hide(0)',
        '(keydown.escape)': 'hide(0)',
    },
})
export class LibToolTipDirective {
    private readonly overlay = inject(Overlay);
    private readonly elementRef = inject(ElementRef<HTMLElement>);
    private readonly viewContainerRef = inject(ViewContainerRef);
    private readonly ariaDescriber = inject(AriaDescriber);

    /** Tooltip message. Empty string disables the tooltip. */
    libTooltip = input<string>('');

    /** Preferred position relative to the trigger. */
    libTooltipPosition = input<LibTooltipPosition>('below');

    /** When true, the tooltip never shows and no description is exposed. */
    libTooltipDisabled = input<boolean, BooleanInput>(false, { transform: coerceBooleanProperty });

    /** Delay (ms) before the tooltip appears on hover/focus. */
    libTooltipShowDelay = input<number, NumberInput>(0, { transform: coerceNumberProperty });

    /** Delay (ms) before the tooltip hides. */
    libTooltipHideDelay = input<number, NumberInput>(0, { transform: coerceNumberProperty });

    /** Extra class(es) applied to the overlay panel. */
    libTooltipClass = input<string | string[]>('');

    /**
     * Accepted for API compatibility with the previous Material-backed directive.
     * Origin-anchored positioning is not implemented; the tooltip always anchors
     * to the trigger element.
     */
    libTooltipPositionAtOrigin = input<boolean, BooleanInput>(false, {
        transform: coerceBooleanProperty,
    });

    /**
     * Accepted for API compatibility. Touch is handled the same as hover; there
     * is no separate long-press gesture handling.
     */
    libTooltipTouchGestures = input<'auto' | 'on' | 'off'>('auto');

    private overlayRef?: OverlayRef;
    private showTimeout?: ReturnType<typeof setTimeout>;
    private hideTimeout?: ReturnType<typeof setTimeout>;
    private describedMessage: string | null = null;

    constructor() {
        // Keep the persistent screen-reader description (aria-describedby) in sync
        // with the message + disabled state.
        effect(() => {
            const message = this.libTooltip();
            const disabled = this.libTooltipDisabled();
            this.syncDescription(disabled ? '' : message);
        });

        inject(DestroyRef).onDestroy(() => {
            this.clearTimeouts();
            this.syncDescription('');
            this.overlayRef?.dispose();
            this.overlayRef = undefined;
        });
    }

    protected show(delay = this.libTooltipShowDelay()): void {
        if (this.libTooltipDisabled() || !this.libTooltip()) {
            return;
        }
        this.clearTimeout('hide');
        if (this.overlayRef?.hasAttached()) {
            return;
        }
        if (delay > 0) {
            this.showTimeout = setTimeout(() => this.show(0), delay);
            return;
        }

        const overlayRef = this.ensureOverlay();
        const ref = overlayRef.attach(
            new ComponentPortal(LibTooltipContentComponent, this.viewContainerRef),
        );
        ref.setInput('text', this.libTooltip());
    }

    protected hide(delay = this.libTooltipHideDelay()): void {
        this.clearTimeout('show');
        if (!this.overlayRef?.hasAttached()) {
            return;
        }
        if (delay > 0) {
            this.hideTimeout = setTimeout(() => this.hide(0), delay);
            return;
        }
        this.overlayRef.detach();
    }

    private ensureOverlay(): OverlayRef {
        if (this.overlayRef) {
            this.overlayRef.updatePositionStrategy(this.buildPositionStrategy());
            return this.overlayRef;
        }
        this.overlayRef = this.overlay.create({
            positionStrategy: this.buildPositionStrategy(),
            scrollStrategy: this.overlay.scrollStrategies.reposition(),
            panelClass: this.libTooltipClass() || undefined,
        });
        return this.overlayRef;
    }

    private buildPositionStrategy() {
        return this.overlay
            .position()
            .flexibleConnectedTo(this.elementRef)
            .withPositions(this.positionsFor(this.libTooltipPosition()))
            .withViewportMargin(8)
            .withPush(true);
    }

    /** Primary + fallback connected positions for the requested side. */
    private positionsFor(position: LibTooltipPosition): ConnectedPosition[] {
        const above: ConnectedPosition = {
            originX: 'center',
            originY: 'top',
            overlayX: 'center',
            overlayY: 'bottom',
            offsetY: -TOOLTIP_OFFSET,
        };
        const below: ConnectedPosition = {
            originX: 'center',
            originY: 'bottom',
            overlayX: 'center',
            overlayY: 'top',
            offsetY: TOOLTIP_OFFSET,
        };
        const before: ConnectedPosition = {
            originX: 'start',
            originY: 'center',
            overlayX: 'end',
            overlayY: 'center',
            offsetX: -TOOLTIP_OFFSET,
        };
        const after: ConnectedPosition = {
            originX: 'end',
            originY: 'center',
            overlayX: 'start',
            overlayY: 'center',
            offsetX: TOOLTIP_OFFSET,
        };

        switch (position) {
            case 'above':
                return [above, below];
            case 'left':
            case 'before':
                return [before, after];
            case 'right':
            case 'after':
                return [after, before];
            case 'below':
            default:
                return [below, above];
        }
    }

    private syncDescription(message: string): void {
        const host = this.elementRef.nativeElement;
        if (this.describedMessage) {
            this.ariaDescriber.removeDescription(host, this.describedMessage);
            this.describedMessage = null;
        }
        if (message) {
            this.ariaDescriber.describe(host, message);
            this.describedMessage = message;
        }
    }

    private clearTimeout(which: 'show' | 'hide'): void {
        const handle = which === 'show' ? this.showTimeout : this.hideTimeout;
        if (handle) {
            clearTimeout(handle);
            if (which === 'show') this.showTimeout = undefined;
            else this.hideTimeout = undefined;
        }
    }

    private clearTimeouts(): void {
        this.clearTimeout('show');
        this.clearTimeout('hide');
    }
}
