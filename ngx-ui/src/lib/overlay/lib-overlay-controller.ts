import { DestroyRef, inject, signal } from '@angular/core';
import {
    Overlay,
    type ConnectedPosition,
    type OverlayRef,
} from '@angular/cdk/overlay';
import { DomPortal } from '@angular/cdk/portal';
import { FocusTrapFactory, type FocusTrap } from '@angular/cdk/a11y';

/**
 * Default connected positions: below the trigger (start-aligned), flipping
 * horizontally then vertically as viewport space requires.
 */
const DEFAULT_POSITIONS: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 4 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
    { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -4 },
];

export interface LibOverlayConfig {
    /** Extra class(es) on the overlay pane. */
    panelClass?: string | string[];
    /**
     * Size the pane from the trigger: `'min'`/`true` sets min-width to the
     * trigger's width; `'exact'` fixes the pane width to it (select-style).
     */
    matchTriggerWidth?: boolean | 'min' | 'exact';
    /** Trap Tab focus inside the pane while open. Default `true`. */
    trapFocus?: boolean;
    /**
     * Restore focus to the trigger when the overlay closes. Default `true`.
     * Outside-pointer dismissals never restore focus (the user is
     * interacting elsewhere); Escape and programmatic closes do.
     */
    restoreFocus?: boolean;
    /**
     * Where to send focus on open. `'first-tabbable'` (default) suits both
     * plain panels and roving-tabindex Aria widgets (the active item is the
     * one tabbable element). Pass a callback for custom targets (e.g. the
     * active option); return null/undefined to fall back to first-tabbable.
     */
    initialFocus?: 'first-tabbable' | 'none' | (() => HTMLElement | null | undefined);
    /** Close on Escape. Default `true`. The event is always consumed. */
    closeOnEscape?: boolean;
    /** Close on pointerdown outside the pane and trigger. Default `true`. */
    closeOnOutsidePointer?: boolean;
    /** Override the connected positions. */
    positions?: ConnectedPosition[];
    /** Called after the overlay closes, however it closed. */
    onClosed?: () => void;
}

export interface LibOverlayOpenOptions {
    /**
     * The element the pane is positioned against — and the focus-restore
     * target. Falls back to `element`'s pre-open parent when omitted
     * (useful in tests), but real triggers should always be passed.
     */
    trigger?: HTMLElement | null;
    /**
     * The DOM element to lift into the overlay pane (a `DomPortal`): it is
     * moved on open and returned to its original DOM position on close, so
     * the owning component keeps normal template bindings into it.
     */
    element: HTMLElement;
}

/**
 * Creates a {@link LibOverlayController} in the current injection context.
 *
 * This is ngx-ui's single floating-panel primitive (see
 * guidelines/frontend/refactor-2026-07/02-library-architecture.md). One
 * behavior contract for every popup:
 *
 * - **Positioning/clipping** — CDK `FlexibleConnectedPositionStrategy` in the
 *   shared overlay container. No more `position:absolute` anchors, manual
 *   body portals, or per-component scroll/resize listeners.
 * - **Layering** — later panes stack above earlier ones, so a panel opened
 *   from inside a dialog is above the dialog, and third-party modals
 *   (Plaid/Stripe) keep winning over everything (`usePopover: false` policy
 *   in `provideLibUi`).
 * - **Escape** — delivered by CDK's `OverlayKeyboardDispatcher` to the
 *   topmost overlay only, so Escape in a panel can never close the dialog
 *   underneath it.
 * - **Focus** — trapped in the pane while open (panels are mini-dialogs),
 *   moved in on open, restored to the trigger on close.
 * - **Dismissal** — `outsidePointerEvents()` (evaluated at pointerdown, so
 *   panel-internal re-renders can't be misread as outside clicks).
 */
export function createLibOverlay(config: LibOverlayConfig = {}): LibOverlayController {
    return new LibOverlayController(
        inject(Overlay),
        inject(FocusTrapFactory),
        inject(DestroyRef),
        config,
    );
}

export class LibOverlayController {
    private overlayRef: OverlayRef | null = null;
    private focusTrap: FocusTrap | null = null;
    private trigger: HTMLElement | null = null;

    private readonly _isOpen = signal(false);
    /** Whether the overlay is currently open. */
    readonly isOpen = this._isOpen.asReadonly();

    constructor(
        private readonly overlay: Overlay,
        private readonly focusTrapFactory: FocusTrapFactory,
        destroyRef: DestroyRef,
        private readonly config: LibOverlayConfig,
    ) {
        destroyRef.onDestroy(() => this.dispose());
    }

    open({ trigger, element }: LibOverlayOpenOptions): void {
        if (this.overlayRef) return;

        const origin = trigger ?? element.parentElement ?? element;
        this.trigger = trigger ?? null;

        const positionStrategy = this.overlay
            .position()
            .flexibleConnectedTo(origin)
            .withPositions(this.config.positions ?? DEFAULT_POSITIONS)
            .withFlexibleDimensions(false)
            .withPush(true)
            .withViewportMargin(8);

        const match = this.config.matchTriggerWidth;
        const originWidth = match ? origin.getBoundingClientRect().width : undefined;
        const overlayRef = this.overlay.create({
            positionStrategy,
            scrollStrategy: this.overlay.scrollStrategies.reposition(),
            panelClass: this.config.panelClass,
            width: match === 'exact' ? originWidth : undefined,
            minWidth: match === true || match === 'min' ? originWidth : undefined,
        });
        this.overlayRef = overlayRef;
        overlayRef.attach(new DomPortal(element));

        overlayRef.keydownEvents().subscribe(event => {
            if (event.key !== 'Escape') return;
            // Consume the key: the CDK dispatcher only delivers to this
            // (topmost) overlay, and stopping propagation keeps any legacy
            // document-level listeners from double-handling it.
            event.preventDefault();
            event.stopPropagation();
            if (this.config.closeOnEscape ?? true) this.close();
        });

        if (this.config.closeOnOutsidePointer ?? true) {
            overlayRef.outsidePointerEvents().subscribe(event => {
                const target = event.target as Node | null;
                if (target && this.trigger?.contains(target)) return;
                // The user is pointing elsewhere — closing must not yank
                // focus back to the trigger.
                this.close({ restoreFocus: false });
            });
        }

        this._isOpen.set(true);

        // Panels typically become visible via a class bound to their open
        // signal, so the pane can be measured before content has its final
        // size — re-run positioning once the first frame has rendered.
        requestAnimationFrame(() => this.overlayRef?.updatePosition());

        if (this.config.trapFocus ?? true) {
            this.focusTrap = this.focusTrapFactory.create(overlayRef.overlayElement);
        }
        this.applyInitialFocus(overlayRef.overlayElement);
    }

    close(options?: { restoreFocus?: boolean }): void {
        if (!this.overlayRef) return;
        const restore = options?.restoreFocus ?? this.config.restoreFocus ?? true;
        const trigger = this.trigger;
        this.dispose();
        if (restore) trigger?.focus();
        this.config.onClosed?.();
    }

    /** Re-run the connected-position calculation (e.g. after content growth). */
    updatePosition(): void {
        this.overlayRef?.updatePosition();
    }

    private applyInitialFocus(pane: HTMLElement): void {
        const initial = this.config.initialFocus ?? 'first-tabbable';
        if (initial === 'none') return;
        // Defer one frame so the portaled content has rendered its bindings
        // (roving tabindex, [attr.tabindex] etc.) before we query it.
        requestAnimationFrame(() => {
            if (!this.overlayRef) return;
            if (typeof initial === 'function') {
                const el = initial();
                if (el) {
                    el.focus({ preventScroll: true });
                    el.scrollIntoView({ block: 'nearest' });
                    return;
                }
            }
            if (this.focusTrap) {
                void this.focusTrap.focusInitialElementWhenReady();
            } else {
                const tabbable = pane.querySelector<HTMLElement>(
                    '[tabindex="0"], button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
                );
                tabbable?.focus({ preventScroll: true });
            }
        });
    }

    private dispose(): void {
        this.focusTrap?.destroy();
        this.focusTrap = null;
        // dispose() detaches the DomPortal, which returns the panel element
        // to its original position in the owning component's DOM.
        this.overlayRef?.dispose();
        this.overlayRef = null;
        this.trigger = null;
        this._isOpen.set(false);
    }
}
