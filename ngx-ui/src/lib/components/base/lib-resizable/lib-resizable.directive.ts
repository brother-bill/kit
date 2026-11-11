import {
    afterNextRender,
    DestroyRef,
    Directive,
    effect,
    ElementRef,
    inject,
    input,
    output,
    Renderer2,
    RendererStyleFlags2,
} from '@angular/core';
import { LIB_STORAGE } from '../../../storage/lib-storage';
import { injectLibText } from '../../../providers/lib-default-strings';

/**
 * `[libResizable]` adds a horizontal resize handle to the host element. The host's
 * `width` is mutated as the user drags the handle, clamped to `[minWidth, maxWidth]`,
 * and persisted under `storageKey` ({@link LIB_STORAGE}: `localStorage` unless
 * overridden) so it survives reloads.
 *
 * Implemented with native `pointerdown`/`pointermove`/`pointerup` listeners so the
 * directive doesn't pull `@angular/cdk/drag-drop` for a 30-line concern. SSR-safe via
 * `Renderer2` and `afterNextRender` for initial-width restore.
 *
 * @example
 * ```html
 * <aside libResizable
 *        side="left"
 *        [minWidth]="280"
 *        [maxWidth]="600"
 *        storageKey="ttb.sidenavWidth">
 *   ...
 * </aside>
 * ```
 *
 * The handle is appended to the host element by the directive itself (no consumer
 * markup required) and styled via the `.lib-resize-handle` class — see the host's
 * stylesheet for visual treatment, or use the bundled
 * `libs/ngx-ui/src/lib/components/base/lib-resizable/lib-resizable.scss`.
 */
@Directive({
    selector: '[libResizable]',
    standalone: true,
    exportAs: 'libResizable',
    host: {
        class: 'lib-resizable-host',
    },
})
export class LibResizableDirective {
    /**
     * Which edge holds the handle. `'left'` puts the handle on the host's leading
     * edge (drag right to shrink, left to grow) — used for right-anchored panels.
     * `'right'` is the mirror — used for left-anchored panels (e.g. a left sidenav).
     */
    readonly side = input<'left' | 'right'>('right');

    /** Minimum width in CSS pixels. Default 200. */
    readonly minWidth = input<number>(200);

    /** Maximum width in CSS pixels. Default 800. */
    readonly maxWidth = input<number>(800);

    /**
     * Storage key ({@link LIB_STORAGE}) where the user's chosen width is persisted. Pick a name
     * unique to the panel — e.g. `'ttb.transactions.rightPanelWidth'`. Pass `''`
     * to skip persistence.
     */
    readonly storageKey = input<string>('');

    /** Disables drag and hides the handle. Used when CSS hides the host. */
    readonly disabled = input<boolean>(false);

    /**
     * If set, the directive writes the resized width to this CSS custom
     * property on the host instead of the `width` property. The host's
     * stylesheet is responsible for consuming the variable
     * (`width: var(--your-var, 280px)`). This lets a more specific class
     * rule on the host override the width without `!important` — useful for
     * "rail" / collapsed layouts. When unset (default), the directive sets
     * `width` directly inline (back-compat for resize-the-host use cases).
     */
    readonly cssVar = input<string | null>(null);

    /** Emits the new width (in CSS pixels) on every drag step and on init-restore. */
    readonly widthChange = output<number>();

    private readonly host = inject(ElementRef<HTMLElement>).nativeElement;
    private readonly renderer = inject(Renderer2);
    private readonly destroyRef = inject(DestroyRef);
    private readonly storage = inject(LIB_STORAGE);
    /** The handle's name, `a11y.resize_panel`, in the app's language. */
    private readonly libText = injectLibText();

    private handle?: HTMLElement;
    private startX = 0;
    private startWidth = 0;

    constructor() {
        afterNextRender(() => {
            this.createHandle();
            this.restoreWidth();
        });
        this.libText.onChange(() => {
            if (this.handle) {
                this.renderer.setAttribute(this.handle, 'aria-label', this.libText.text('a11y.resize_panel'));
            }
        });

        // When the directive is disabled (e.g. the sidenav collapses to a rail),
        // clear the inline width styles we wrote. `applyWidth` sets an inline
        // `flex: 0 0 <px>` whose flex-basis would otherwise beat the host's own
        // width rule (even `!important`) and pin the panel at its expanded size.
        // Re-enabling restores the persisted/resized width.
        effect(() => {
            if (this.disabled()) {
                this.clearInlineWidth();
            } else {
                this.restoreWidth();
            }
        });

        this.destroyRef.onDestroy(() => this.disposeHandle());
    }

    /** Remove the inline width styles so a host stylesheet rule can take over. */
    private clearInlineWidth(): void {
        const cssVar = this.cssVar();
        if (cssVar) {
            this.renderer.removeStyle(this.host, cssVar, RendererStyleFlags2.DashCase);
        } else {
            this.renderer.removeStyle(this.host, 'width');
        }
        this.renderer.removeStyle(this.host, 'flex');
    }

    private createHandle(): void {
        if (this.disabled()) return;
        const handle = this.renderer.createElement('div') as HTMLDivElement;
        this.renderer.addClass(handle, 'lib-resize-handle');
        this.renderer.addClass(handle, `lib-resize-handle--${this.side()}`);
        this.renderer.setAttribute(handle, 'role', 'separator');
        this.renderer.setAttribute(handle, 'aria-orientation', 'vertical');
        this.renderer.setAttribute(handle, 'tabindex', '0');
        this.renderer.setAttribute(handle, 'aria-label', this.libText.text('a11y.resize_panel'));
        // A focusable role="separator" requires aria-valuenow (+min/max) per ARIA.
        this.renderer.setAttribute(handle, 'aria-valuemin', String(this.minWidth()));
        this.renderer.setAttribute(handle, 'aria-valuemax', String(this.maxWidth()));
        this.renderer.setAttribute(
            handle,
            'aria-valuenow',
            String(Math.round(this.host.getBoundingClientRect().width)),
        );

        const onPointerDown = (event: PointerEvent) => this.onPointerDown(event);
        const onKeydown = (event: KeyboardEvent) => this.onKeydown(event);
        handle.addEventListener('pointerdown', onPointerDown);
        handle.addEventListener('keydown', onKeydown);

        this.renderer.appendChild(this.host, handle);
        this.handle = handle;

        this.destroyRef.onDestroy(() => {
            handle.removeEventListener('pointerdown', onPointerDown);
            handle.removeEventListener('keydown', onKeydown);
        });
    }

    private disposeHandle(): void {
        if (this.handle) {
            this.renderer.removeChild(this.host, this.handle);
            this.handle = undefined;
        }
    }

    private onPointerDown(event: PointerEvent): void {
        event.preventDefault();
        event.stopPropagation();
        this.startX = event.clientX;
        this.startWidth = this.host.getBoundingClientRect().width;
        this.handle?.setPointerCapture(event.pointerId);

        const onMove = (e: PointerEvent) => this.onPointerMove(e);
        const onUp = (e: PointerEvent) => {
            this.handle?.releasePointerCapture(e.pointerId);
            this.handle?.removeEventListener('pointermove', onMove);
            this.handle?.removeEventListener('pointerup', onUp);
            this.handle?.removeEventListener('pointercancel', onUp);
            this.persistWidth();
        };
        this.handle?.addEventListener('pointermove', onMove);
        this.handle?.addEventListener('pointerup', onUp);
        this.handle?.addEventListener('pointercancel', onUp);
    }

    private onPointerMove(event: PointerEvent): void {
        const delta = event.clientX - this.startX;
        // Drag direction is sign-flipped depending on which edge the handle sits on:
        //   side='left'  → dragging right SHRINKS the host (negative delta grows).
        //   side='right' → dragging right GROWS the host.
        const signedDelta = this.side() === 'left' ? -delta : delta;
        const newWidth = this.clamp(this.startWidth + signedDelta);
        this.applyWidth(newWidth);
    }

    /** Keyboard accessibility: arrow keys nudge by 16px, shift by 64px. */
    private onKeydown(event: KeyboardEvent): void {
        const isLeft = event.key === 'ArrowLeft';
        const isRight = event.key === 'ArrowRight';
        if (!isLeft && !isRight) return;
        event.preventDefault();
        const step = event.shiftKey ? 64 : 16;
        const direction = (isRight ? 1 : -1) * (this.side() === 'left' ? -1 : 1);
        const current = this.host.getBoundingClientRect().width;
        const newWidth = this.clamp(current + direction * step);
        this.applyWidth(newWidth);
        this.persistWidth();
    }

    private clamp(value: number): number {
        return Math.max(this.minWidth(), Math.min(this.maxWidth(), Math.round(value)));
    }

    private applyWidth(width: number): void {
        const cssVar = this.cssVar();
        if (cssVar) {
            // Set the CSS variable so the host stylesheet can layer overrides
            // (e.g. a rail class) via normal specificity. DashCase flag tells
            // Renderer2 to use el.style.setProperty() — required for any
            // dash-prefixed name; the default el.style[name] = value path
            // silently no-ops on CSS custom properties.
            this.renderer.setStyle(this.host, cssVar, `${width}px`, RendererStyleFlags2.DashCase);
        } else {
            // Default: write width directly (back-compat for resizable panels
            // in flex containers — the inline style is read by flex layout).
            this.renderer.setStyle(this.host, 'width', `${width}px`);
        }
        this.renderer.setStyle(this.host, 'flex', `0 0 ${width}px`);
        if (this.handle) {
            this.renderer.setAttribute(this.handle, 'aria-valuenow', String(width));
        }
        this.widthChange.emit(width);
    }

    private restoreWidth(): void {
        const key = this.storageKey();
        if (!key) return;
        // LIB_STORAGE never throws: blocked storage reads as nothing saved.
        const raw = this.storage.getItem(key);
        if (raw == null) return;
        const parsed = parseInt(raw, 10);
        if (Number.isNaN(parsed)) return;
        this.applyWidth(this.clamp(parsed));
    }

    private persistWidth(): void {
        const key = this.storageKey();
        if (!key) return;
        // Clamp before persisting so a degenerate measurement (e.g. host
        // briefly off-screen, layout-less test environment) can't poison the
        // saved value to something below `minWidth` on reload.
        const width = this.clamp(this.host.getBoundingClientRect().width);
        this.storage.setItem(key, String(width));
    }
}
