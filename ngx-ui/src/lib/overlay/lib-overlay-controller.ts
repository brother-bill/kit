import { DestroyRef, inject, NgZone, signal } from '@angular/core';
import {
    Overlay,
    type ConnectedPosition,
    type OverlayRef,
} from '@angular/cdk/overlay';
import { DomPortal } from '@angular/cdk/portal';
import type { Direction } from '@angular/cdk/bidi';
import { FocusTrapFactory, InteractivityChecker, type FocusTrap } from '@angular/cdk/a11y';

/**
 * Candidate elements for tabbability checks. Deliberately BROAD (no
 * :not([disabled]), no tabindex filtering, `a[href]` never bare `[href]` —
 * which would match the icon sprite's `<svg><use href>`): candidates are
 * verified by CDK's `InteractivityChecker` focusability and tabbability
 * checks, the single source of truth for "can Tab reach this" (visibility,
 * disabled, tabindex=-1,
 * frame/SVG quirks). Do not hand-roll tabbable selectors elsewhere.
 */
const TABBABLE_CANDIDATES = 'a[href], button, input, select, textarea, [tabindex]';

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
     * Size the pane from the origin (the trigger unless `origin` is passed to
     * `open()`): `'min'`/`true` sets min-width to its width; `'exact'` fixes
     * the pane width to it (select-style).
     */
    matchTriggerWidth?: boolean | 'min' | 'exact';
    /** Trap Tab focus inside the pane while open. Default `true`. */
    trapFocus?: boolean;
    /**
     * Non-modal alternative to `trapFocus` (set that to `false` with this):
     * manage the pane's sequential-focus EDGES instead of trapping. The pane
     * is portaled to the overlay container at the end of <body>, so native
     * Tab past its last control walks off the document and Shift+Tab before
     * its first control jumps to the page bottom. With this on:
     * - Shift+Tab from the first tabbable → close, restore focus to trigger.
     * - Tab from the last tabbable → close, focus the next tabbable AFTER
     *   the trigger — as if the pane sat right after it in the document
     *   (WCAG 2.4.3). Default `false`.
     */
    sequentialFocusEdges?: boolean;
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
    /**
     * Close when the user points outside the pane and the trigger. Default
     * `true`, which means `'click'`.
     * - `'click'` — CDK `outsidePointerEvents()`: the target is captured at
     *   pointerdown but the close happens on the `click` / `auxclick` /
     *   `contextmenu` that follows, i.e. after the button or finger lifts.
     * - `'pointerdown'` — close the moment the button goes down or the finger
     *   touches (a tap fires `pointerdown` too). The event is not prevented,
     *   so the click it becomes still reaches its target: pointing at another
     *   trigger closes this pane and opens that one in the same gesture.
     *   Pointerdowns inside an overlay stacked above this one (a select
     *   opened from the pane) are not outside.
     * - `false` — never.
     */
    closeOnOutsidePointer?: boolean | 'click' | 'pointerdown';
    /** Override the connected positions. */
    positions?: ConnectedPosition[];
    /**
     * Called with the position the pane was placed at, whenever that changes
     * (a flip from below to above, say) — e.g. to point an arrow at the
     * trigger from the right edge.
     */
    onPositionChange?: (position: ConnectedPosition) => void;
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
     * Position and size the pane against this element instead of `trigger`
     * — e.g. a form field's outlined box around an inset control (see
     * {@link LIB_OVERLAY_ORIGIN}). A viewport point works too, for a context
     * menu opened where the pointer was (nothing to match a width to, so
     * `matchTriggerWidth` is ignored for one). Focus restore and the
     * outside-pointer check still use `trigger`.
     */
    origin?: HTMLElement | { x: number; y: number } | null;
    /**
     * The DOM element to lift into the overlay pane (a `DomPortal`): it is
     * moved on open and returned to its original DOM position on close, so
     * the owning component keeps normal template bindings into it.
     */
    element: HTMLElement;
    /**
     * Which way `start` and `end` positions resolve, and the pane's `dir`.
     * Defaults to the app's `Directionality`; pass the trigger's own when it
     * sits in a `dir` subtree of its own. CDK mirrors `start`/`end` but never
     * an `offsetX`: positions with one must be written for the direction
     * passed (see `positions`).
     */
    direction?: Direction;
    /** The connected positions for this open, over the config's. */
    positions?: ConnectedPosition[];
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
 * - **Dismissal** — by default CDK `outsidePointerEvents()`, which closes on
 *   the `click` after the pointer is released. The target it tests is the
 *   one captured at pointerdown, so panel-internal re-renders between down
 *   and up can't be misread as outside clicks. `closeOnOutsidePointer:
 *   'pointerdown'` closes at pointerdown instead.
 */
export function createLibOverlay(config: LibOverlayConfig = {}): LibOverlayController {
    return new LibOverlayController(
        inject(Overlay),
        inject(FocusTrapFactory),
        inject(InteractivityChecker),
        inject(DestroyRef),
        inject(NgZone),
        config,
    );
}

export class LibOverlayController {
    private overlayRef: OverlayRef | null = null;
    private focusTrap: FocusTrap | null = null;
    private trigger: HTMLElement | null = null;
    /** Removes the `'pointerdown'` outside-dismissal listener, when one is on. */
    private removePointerDownListener: (() => void) | null = null;
    /**
     * Animation frames this controller has asked for and not yet seen.
     *
     * Both of the deferrals below touch the overlay one frame after they are
     * scheduled, and an overlay can close inside that frame — the trigger is
     * clicked twice, a route changes, or a test destroys its fixture. The work
     * would then run against an `OverlayRef` that `dispose()` has already torn
     * down, and `updatePosition()` on one of those throws.
     *
     * A throw inside a `requestAnimationFrame` callback is worse than it looks.
     * In a browser it is one red console line. Under jsdom it kills the whole
     * animation-frame loop for the rest of the process: `requestAnimationFrame`
     * keeps accepting callbacks and returning ids, and never invokes any of
     * them again. Because `@angular/build:unit-test` runs vitest with
     * `isolate: false`, that is one worker shared by many spec files, so a
     * single disposed overlay silently switched off rAF for everything that ran
     * after it — which is how three klippy tests in tt-budget timed out at
     * exactly 5000ms on CI while passing on a many-core dev box (2026-09-20).
     * Which files share a worker depends on the host's core count, so the
     * damage moved around and never reproduced where anyone was looking.
     *
     * So the frames are tracked and canceled on dispose, and the callback is
     * not run at all once the overlay is gone.
     */
    private readonly pendingFrames = new Set<number>();

    private readonly _isOpen = signal(false);
    /** Whether the overlay is currently open. */
    readonly isOpen = this._isOpen.asReadonly();

    constructor(
        private readonly overlay: Overlay,
        private readonly focusTrapFactory: FocusTrapFactory,
        private readonly interactivity: InteractivityChecker,
        destroyRef: DestroyRef,
        private readonly zone: NgZone,
        private readonly config: LibOverlayConfig,
    ) {
        destroyRef.onDestroy(() => this.dispose());
    }

    open({ trigger, origin: anchor, element, direction, positions }: LibOverlayOpenOptions): void {
        if (this.overlayRef) return;

        const origin = anchor ?? trigger ?? element.parentElement ?? element;
        this.trigger = trigger ?? null;

        const positionStrategy = this.overlay
            .position()
            .flexibleConnectedTo(origin)
            .withPositions(positions ?? this.config.positions ?? DEFAULT_POSITIONS)
            .withFlexibleDimensions(false)
            .withPush(true)
            .withViewportMargin(8);
        const onPositionChange = this.config.onPositionChange;
        if (onPositionChange) {
            // Completes when the overlay is disposed.
            positionStrategy.positionChanges.subscribe(change =>
                onPositionChange(change.connectionPair),
            );
        }

        const match = this.config.matchTriggerWidth;
        const originWidth =
            match && origin instanceof Element ? origin.getBoundingClientRect().width : undefined;
        const overlayRef = this.overlay.create({
            positionStrategy,
            scrollStrategy: this.overlay.scrollStrategies.reposition(),
            panelClass: this.config.panelClass,
            direction,
            width: match === 'exact' ? originWidth : undefined,
            minWidth: match === true || match === 'min' ? originWidth : undefined,
        });
        this.overlayRef = overlayRef;
        overlayRef.attach(new DomPortal(element));

        if (this.config.trapFocus ?? true) {
            overlayRef.keydownEvents().subscribe(event => this.handleTrappedTab(event));
        } else if (this.config.sequentialFocusEdges) {
            overlayRef.keydownEvents().subscribe(event => this.handleFocusEdge(event));
        }

        overlayRef.keydownEvents().subscribe(event => {
            if (event.key !== 'Escape') return;
            // Consume the key: the CDK dispatcher only delivers to this
            // (topmost) overlay, and stopping propagation keeps any legacy
            // document-level listeners from double-handling it.
            event.preventDefault();
            event.stopPropagation();
            if (this.config.closeOnEscape ?? true) this.close();
        });

        const outside = this.config.closeOnOutsidePointer ?? true;
        if (outside === 'pointerdown') {
            this.listenForOutsidePointerDown(overlayRef);
        } else if (outside) {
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
        this.onNextFrame(() => this.overlayRef?.updatePosition());

        if (this.config.trapFocus ?? true) {
            // Keep CDK's initial-focus helpers and destroy lifecycle, but never
            // attach its aria-hidden, tabbable anchors. Sequential containment
            // runs through the topmost overlay's keyboard stream instead.
            this.focusTrap = this.focusTrapFactory.create(overlayRef.overlayElement, true);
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

    /** Whether the open pane currently contains a Tab-reachable element. */
    hasTabbable(): boolean {
        const pane = this.overlayRef?.overlayElement;
        return pane != null && this.tabbablesIn(pane).length > 0;
    }

    /**
     * Focus the pane's first tabbable now. Returns whether focus moved.
     * Dev builds narrate the outcome (this diagnosed a bug where a bare
     * `[href]` selector "focused" an unfocusable SVG `<use>`).
     */
    focusFirstTabbable(): boolean {
        const pane = this.overlayRef?.overlayElement;
        const target = pane ? (this.tabbablesIn(pane)[0] ?? null) : null;
        target?.focus({ preventScroll: true });
        const moved = target !== null && document.activeElement === target;
        if (typeof ngDevMode !== 'undefined' && ngDevMode) {
            if (target === null) {
                console.info('lib-overlay: no tabbable content in the pane to focus.', pane);
            } else if (moved) {
                console.info('lib-overlay: focus moved into pane →', target);
            } else {
                console.info(
                    'lib-overlay: tried to focus',
                    target,
                    'but activeElement is',
                    document.activeElement,
                    '(something stole or refused focus)',
                );
            }
        }
        return moved;
    }

    private tabbablesIn(root: HTMLElement): HTMLElement[] {
        return Array.from(root.querySelectorAll<HTMLElement>(TABBABLE_CANDIDATES)).filter(el =>
            this.interactivity.isFocusable(el) && this.interactivity.isTabbable(el),
        );
    }

    private handleTrappedTab(event: KeyboardEvent): void {
        const pane = this.overlayRef?.overlayElement;
        if (event.key !== 'Tab' || event.defaultPrevented || !pane) return;
        if (!(event.target instanceof Node) || !pane.contains(event.target)) return;

        // Panels can replace steps, filter items or move their roving tabindex
        // while open. Always use the current DOM, including footer controls.
        const tabbables = this.tabbablesIn(pane);
        const active = document.activeElement;
        const boundary = event.shiftKey ? tabbables[0] : tabbables[tabbables.length - 1];
        if (tabbables.length && active !== boundary && tabbables.includes(active as HTMLElement)) {
            return; // Interior navigation stays native.
        }

        event.preventDefault();
        if (tabbables.length > 0) {
            const target = event.shiftKey ? tabbables[tabbables.length - 1] : tabbables[0];
            target.focus({ preventScroll: true });
        } else {
            // Only make the pane focusable when containment needs a fallback;
            // initialFocus='none' must leave focus alone on open.
            pane.tabIndex = -1;
            pane.focus({ preventScroll: true });
        }
    }

    private handleFocusEdge(event: KeyboardEvent): void {
        if (event.key !== 'Tab' || !this.overlayRef) return;
        const tabbables = this.tabbablesIn(this.overlayRef.overlayElement);
        if (tabbables.length === 0) return;

        const active = document.activeElement;
        if (event.shiftKey && active === tabbables[0]) {
            event.preventDefault();
            this.close({ restoreFocus: true });
        } else if (!event.shiftKey && active === tabbables[tabbables.length - 1]) {
            event.preventDefault();
            // ORDER MATTERS: move focus OUT first, close after. Disposing
            // first rips the pane out from under the focused element — the
            // browser resets focus to <body> at that instant, and anything
            // reacting to the close (zoneless CD, signal effects) runs while
            // focus is in limbo. Focusing first makes the close a no-op for
            // focus. (Focus leaving the pane may itself trigger a consumer's
            // focus-out close — close() below is idempotent.)
            const target = this.nextAfterTrigger();
            const trigger = this.trigger;
            (target ?? trigger)?.focus();
            if (typeof ngDevMode !== 'undefined' && ngDevMode) {
                console.info(
                    'lib-overlay: Tab past last control — next-after-trigger =',
                    target,
                    '| activeElement after focus:',
                    document.activeElement,
                );
            }
            this.close({ restoreFocus: false });
        }
    }

    /**
     * The element sequential focus should reach after the trigger, computed
     * while the pane is still open (document scan excludes all overlay
     * content).
     */
    private nextAfterTrigger(): HTMLElement | null {
        const trigger = this.trigger;
        if (!trigger) return null;
        const all = Array.from(
            document.querySelectorAll<HTMLElement>(TABBABLE_CANDIDATES),
        ).filter(
            el =>
                (el === trigger || this.interactivity.isTabbable(el)) &&
                el.closest('.cdk-overlay-container') === null,
        );
        const index = all.indexOf(trigger);
        return index >= 0 ? (all[index + 1] ?? null) : null;
    }

    /**
     * `closeOnOutsidePointer: 'pointerdown'`. Capture phase on the document,
     * registered outside Angular like CDK's own dispatcher, so every
     * pointerdown in the app doesn't schedule change detection — only one
     * that actually closes re-enters the zone.
     */
    private listenForOutsidePointerDown(overlayRef: OverlayRef): void {
        const listener = (event: PointerEvent): void => {
            const target = event.composedPath()[0] ?? event.target;
            if (!(target instanceof Node) || this.isInsideOrAbove(overlayRef, target)) return;
            // No preventDefault: the click this pointerdown turns into must
            // still land, so pointing at another trigger opens it at once.
            this.zone.run(() => this.close({ restoreFocus: false }));
        };
        this.zone.runOutsideAngular(() =>
            document.addEventListener('pointerdown', listener, { capture: true }),
        );
        this.removePointerDownListener = () =>
            document.removeEventListener('pointerdown', listener, { capture: true });
    }

    /**
     * Whether a pointer target is part of this overlay for dismissal: inside
     * the pane, on the trigger, or inside a pane stacked above this one (CDK
     * appends each newly attached overlay's host after the others, so
     * document order is stacking order — the same rule CDK's click
     * dispatcher applies by walking its overlays topmost-first).
     */
    private isInsideOrAbove(overlayRef: OverlayRef, target: Node): boolean {
        if (overlayRef.overlayElement.contains(target)) return true;
        if (this.trigger?.contains(target)) return true;
        const otherHost = (target instanceof Element ? target : target.parentElement)?.closest(
            '.cdk-overlay-container > *',
        );
        return (
            otherHost != null &&
            (overlayRef.hostElement.compareDocumentPosition(otherHost) &
                Node.DOCUMENT_POSITION_FOLLOWING) !==
                0
        );
    }

    private applyInitialFocus(pane: HTMLElement): void {
        const initial = this.config.initialFocus ?? 'first-tabbable';
        if (initial === 'none') return;
        // Defer one frame so the portaled content has rendered its bindings
        // (roving tabindex, [attr.tabindex] etc.) before we query it.
        this.onNextFrame(() => {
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
                this.tabbablesIn(pane)[0]?.focus({ preventScroll: true });
            }
        });
    }

    /**
     * Run `work` on the next animation frame, but only if this overlay is
     * still open by the time it arrives — see `pendingFrames`.
     */
    private onNextFrame(work: () => void): void {
        const id = requestAnimationFrame(() => {
            this.pendingFrames.delete(id);
            if (!this.overlayRef) return;
            work();
        });
        this.pendingFrames.add(id);
    }

    private dispose(): void {
        for (const id of this.pendingFrames) cancelAnimationFrame(id);
        this.pendingFrames.clear();
        this.removePointerDownListener?.();
        this.removePointerDownListener = null;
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
