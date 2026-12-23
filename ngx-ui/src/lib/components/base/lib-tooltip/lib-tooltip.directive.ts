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
import { hasModifierKey } from '@angular/cdk/keycodes';
import { coerceBooleanProperty, coerceNumberProperty } from '@angular/cdk/coercion';
import type { BooleanInput, NumberInput } from '@angular/cdk/coercion';
import { LibTooltipContentComponent } from './lib-tooltip-content.component';

export type LibTooltipPosition = 'above' | 'below' | 'left' | 'right' | 'before' | 'after';

/** Gap (px) between the trigger and the tooltip bubble. */
const TOOLTIP_OFFSET = 8;

/**
 * Default grace period (ms) before a pointer-out hides the bubble: long enough
 * for the pointer to cross {@link TOOLTIP_OFFSET} onto the bubble (WCAG 1.4.13
 * "hoverable"), short enough that the bubble does not linger.
 */
const DEFAULT_HIDE_DELAY = 100;

/**
 * Accessible tooltip directive built on CDK Overlay + `AriaDescriber`.
 *
 * - Shows on hover and keyboard focus; hides on blur, mouse-leave, or Escape.
 * - A press puts it away: the label has done its job, and a tap must not leave
 *   a bubble over a phone's screen. It shows again once the pointer or the
 *   focus has left and come back. A control that refuses its press
 *   (`aria-disabled="true"`) keeps it, since the bubble says why.
 * - Meets WCAG 1.4.13 (content on hover or focus):
 *   - **Hoverable**: the pointer can travel from the trigger onto the bubble
 *     and stay there; the hide waits `libTooltipHideDelay` (100 ms by
 *     default) and is cancelled when the pointer enters the bubble.
 *   - **Dismissable**: Escape hides an open bubble wherever focus is, not only
 *     on the trigger. CDK hands the key to the topmost overlay only, so a
 *     dialog under the tooltip stays open; a second Escape reaches it.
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
        '(mouseleave)': 'onLeave()',
        '(focus)': 'show()',
        '(blur)': 'onBlur()',
        '(pointerdown)': 'onPress()',
        // Escape on an OPEN bubble is handled by the overlay's keydownEvents
        // (see ensureOverlay); this only cancels a show still waiting on its delay.
        '(keydown.escape)': 'cancelPendingShow()',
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

    /**
     * Delay (ms) before the tooltip hides after the pointer leaves the trigger
     * or the bubble. Blur and Escape always hide at once.
     */
    libTooltipHideDelay = input<number, NumberInput>(DEFAULT_HIDE_DELAY, {
        transform: coerceNumberProperty,
    });

    /**
     * Escape puts the bubble away AND still reaches the page. For a control
     * over a game or a canvas, where Escape has a job of its own (leave the
     * HUD, open the menu) that a hint must not use up. In a dialog leave it
     * off: there one Escape closes one thing.
     */
    libTooltipPassEscape = input<boolean, BooleanInput>(false, { transform: coerceBooleanProperty });

    /** Extra class(es) applied to the overlay panel. */
    libTooltipClass = input<string | string[]>('');

    /**
     * Accepted for API compatibility. Origin-anchored positioning is not
     * implemented; the tooltip always anchors to the trigger element.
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
    /** Pressed since the pointer or focus last came: no bubble until it leaves. */
    private pressed = false;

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
        if (this.pressed || this.libTooltipDisabled() || !this.libTooltip()) {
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

    protected onPress(): void {
        if (this.elementRef.nativeElement.getAttribute('aria-disabled') === 'true') return;
        this.pressed = true;
        this.hide(0);
    }

    protected onLeave(): void {
        this.pressed = false;
        this.hide();
    }

    protected onBlur(): void {
        this.pressed = false;
        this.hide(0);
    }

    protected cancelPendingShow(): void {
        if (!this.overlayRef?.hasAttached()) {
            this.clearTimeout('show');
        }
    }

    private ensureOverlay(): OverlayRef {
        if (this.overlayRef) {
            this.overlayRef.updatePositionStrategy(this.buildPositionStrategy());
            return this.overlayRef;
        }
        const overlayRef = this.overlay.create({
            positionStrategy: this.buildPositionStrategy(),
            scrollStrategy: this.overlay.scrollStrategies.reposition(),
            panelClass: this.libTooltipClass() || undefined,
        });

        // Dismissable: Escape anywhere while the bubble is open. The overlay
        // receives keydown only while attached, and only when it is the
        // topmost overlay listening for keys, so an underlying dialog keeps
        // its own Escape. The stream completes when the overlay is disposed.
        overlayRef.keydownEvents().subscribe(event => {
            if (event.key === 'Escape' && !hasModifierKey(event)) {
                if (!this.libTooltipPassEscape()) {
                    event.preventDefault();
                    event.stopPropagation();
                }
                this.hide(0);
            }
        });

        // Hoverable: the pane outlives attach/detach, so these are bound once
        // and removed with it on dispose.
        const pane = overlayRef.overlayElement;
        pane.addEventListener('pointerenter', () => this.clearTimeout('hide'));
        pane.addEventListener('pointerleave', () => this.hide());

        this.overlayRef = overlayRef;
        return overlayRef;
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
