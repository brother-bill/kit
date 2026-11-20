import { DestroyRef, type Signal, afterRenderEffect, computed, inject, signal, untracked } from '@angular/core';
import {
    type LibGameActionBarAnchor,
    type LibGameActionBarBounds,
    type LibGameActionBarPosition,
    type LibGameActionBarSize,
    libGameActionBarPlacement,
} from '../lib-game-action-bar/lib-game-action-bar.placement';

/**
 * Where an absolutely positioned `host` goes next to `anchor()`, inside its
 * offset parent (`libGameActionBarPlacement`): `null` while there is no
 * anchor, and until the host has measured itself and its parent once.
 *
 * It measures after each render with an anchor (so a new anchor, or new
 * content, is re-measured), and again whenever the host or its offset
 * parent resizes. Call it in an injection context (a component's field
 * initializer or constructor); it disconnects with the component.
 *
 * Shared by the anchored game components (`lib-game-action-bar`,
 * `lib-game-popover`), so they place and re-place the same way.
 */
export function libGameAnchoredPosition(
    host: HTMLElement,
    anchor: () => LibGameActionBarAnchor | null,
    gap: () => number,
): Signal<LibGameActionBarPosition | null> {
    const size = signal<LibGameActionBarSize | null>(null);
    const bounds = signal<LibGameActionBarBounds | null>(null);

    /** Read the host's size and its offset parent's box. Returns that parent. */
    const measure = (): HTMLElement | null => {
        if (anchor() === null) return null;
        const parent = host.offsetParent instanceof HTMLElement ? host.offsetParent : null;
        size.set({ width: host.offsetWidth, height: host.offsetHeight });
        bounds.set(
            parent
                ? { left: 0, top: 0, width: parent.clientWidth, height: parent.clientHeight }
                : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight },
        );
        return parent;
    };

    let observed: Element | null = null;
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => measure());
    if (observer) observer.observe(host);
    inject(DestroyRef).onDestroy(() => observer?.disconnect());

    afterRenderEffect(() => {
        if (anchor() === null) return;
        untracked(() => {
            const parent = measure();
            if (observer && parent !== observed) {
                if (observed) observer.unobserve(observed);
                if (parent) observer.observe(parent);
                observed = parent;
            }
        });
    });

    return computed(() => {
        const at = anchor();
        const ownSize = size();
        const box = bounds();
        return at && ownSize && box ? libGameActionBarPlacement(at, ownSize, box, gap()) : null;
    });
}
