import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ElementRef,
    ViewEncapsulation,
    afterNextRender,
    afterRenderEffect,
    booleanAttribute,
    computed,
    contentChildren,
    effect,
    inject,
    input,
    numberAttribute,
    output,
    signal,
    untracked,
} from '@angular/core';
import { Directionality } from '@angular/cdk/bidi';
import { hasModifierKey } from '@angular/cdk/keycodes';
import { LibRovingToolbarDirective } from '../../../directives/lib-roving-toolbar.directive';
import { LibGamepadService } from '../../../services/gamepad/lib-gamepad.service';
import { LibGamepadButton } from '../../../services/gamepad/lib-gamepad.types';
import { LibGameScrollStripComponent } from '../lib-game-scroll-strip/lib-game-scroll-strip.component';
import { LibGameActionBarItemDirective } from './lib-game-action-bar-item.directive';
import {
    LIB_GAME_ACTION_BAR_GAP,
    type LibGameActionBarAnchor,
    type LibGameActionBarBounds,
    type LibGameActionBarSize,
    libGameActionBarPlacement,
} from './lib-game-action-bar.placement';

/**
 * Action names the bar registers on `LibGamepadService` when its `gamepad`
 * input turns on (each time, so remap one by registering the same name
 * after that; registering replaces the whole mapping). The keyboard side is
 * empty on purpose: the arrows are the roving toolbar's, Enter/Space the
 * focused button's native click, and Escape the bar's own keydown, so
 * mapping keys here would make each press act twice.
 */
export const LIB_GAME_ACTION_BAR_ACTIONS = {
    /** Visually left: the previous item, or the next one in RTL. */
    LEFT: 'libGameActionBarLeft',
    /** Visually right. */
    RIGHT: 'libGameActionBarRight',
    CONFIRM: 'libGameActionBarConfirm',
    BACK: 'libGameActionBarBack',
} as const;

/**
 * A compact bar of square icon buttons (a piece's actions in an editor, a
 * unit's orders), one Tab stop, that scrolls sideways when it does not fit.
 *
 * Composed, not reinvented:
 * - **Roving focus is `LibRovingToolbarDirective`** (a host directive):
 *   `role="toolbar"`, ArrowLeft/Right with wrap, Home/End, RTL, disabled
 *   items skipped. `ariaLabel` names the toolbar.
 * - **Overflow is `lib-game-scroll-strip`**: the items sit in one, so a bar
 *   wider than its box scrolls with the strip's page arrows, and focus
 *   (Tab, an arrow, a pad step, `focusItem`) scrolls the item into view.
 *   When it fits there are no arrows. The bar is as wide as its items, at
 *   most its container (`max-width: 100%`).
 * - **Items are `[libGameActionBarItem]` buttons** (see
 *   `LibGameActionBarItemDirective`): a `libGameBtn`, a tooltip and a name
 *   in one `label`.
 *
 * **Escape** (with no modifier) emits `dismiss`, and so does B on a pad.
 * The bar does not hide itself: the host closes it and puts focus back.
 *
 * **Host-driven**, for an app that reads the pad itself: `focusFirst()`,
 * `focusItem(i)`, `step(delta)`, `activateFocused()` and the `activeIndex`
 * signal, all over the items in content order (disabled ones keep their
 * index but are never landed on). Or turn on **`gamepad`** (off by
 * default) and the bar registers `LIB_GAME_ACTION_BAR_ACTIONS` on
 * `LibGamepadService` the way `lib-game-menu` does: d-pad / left stick
 * left-right steps, A activates, B dismisses; the confirm grace is armed
 * when it turns on, so the A that opened the bar does not press its first
 * item. Turn it on only while the bar is what the pad drives.
 *
 * **Placement** (optional): bind `anchor` to a point, or a box
 * (`LibGameActionBarRect`, the thing's whole on-screen extent), in the
 * coordinates of the bar's offset parent (its nearest positioned
 * ancestor's padding box) and the bar positions itself absolutely, centred
 * above it, flipped below (a box's bottom) when there is no room, clamped
 * inside that parent (`libGameActionBarPlacement`). It stays invisible
 * until it has measured.
 *
 * Look, as custom properties on the host:
 *
 *   --lib-game-action-bar-bg          (default --lib-game-menu-bg, else none)
 *   --lib-game-action-bar-padding     (default 4px)
 *   --lib-game-action-bar-radius      (default 0)
 *   --lib-game-action-bar-gap         (between items; default 4px)
 *   --lib-game-action-bar-item-size   (both sides; floored at the item min)
 *   --lib-game-action-bar-item-min    (the tap-target floor; 44px. Inside a
 *                                      CSS-zoomed box, restate 44 real px
 *                                      through the zoom's inverse)
 *   --lib-game-action-bar-icon-size   (the projected img / lib-icon; 28px)
 *   --lib-game-action-bar-icon-rendering (an img's image-rendering; pixelated)
 *
 * @example
 * ```html
 * <div class="board" style="position: relative">
 *   <lib-game-action-bar ariaLabel="Piece" [anchor]="pieceTop()" (dismiss)="closeBar()">
 *     <button libGameActionBarItem label="Rotate" (click)="rotate()"><img src="rotate.png" alt="" /></button>
 *     <button libGameActionBarItem label="Lock" [pressed]="locked()" (click)="toggleLock()"><img src="lock.png" alt="" /></button>
 *     <button libGameActionBarItem label="Remove" [disabled]="!canRemove()" (click)="remove()"><img src="bin.png" alt="" /></button>
 *   </lib-game-action-bar>
 * </div>
 * ```
 */
@Component({
    selector: 'lib-game-action-bar',
    standalone: true,
    exportAs: 'libGameActionBar',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [LibGameScrollStripComponent],
    hostDirectives: [LibRovingToolbarDirective],
    template: `
        <lib-game-scroll-strip [prevLabel]="prevLabel()" [nextLabel]="nextLabel()">
            <ng-content />
        </lib-game-scroll-strip>
    `,
    styles: `
        .lib-game-action-bar {
            display: inline-flex;
            box-sizing: border-box;
            /* As wide as the items, at most the container: past that the
               strip scrolls. min-width: 0 lets a flex parent shrink it. */
            max-width: 100%;
            min-width: 0;
            vertical-align: middle;
            padding: var(--lib-game-action-bar-padding, 4px);
            border-radius: var(--lib-game-action-bar-radius, 0);
            background: var(--lib-game-action-bar-bg, var(--lib-game-menu-bg, none));
        }
        .lib-game-action-bar--anchored {
            position: absolute;
            z-index: 1;
        }
        .lib-game-action-bar > .lib-game-scroll-strip {
            flex: 1 1 auto;
            --lib-game-scroll-strip-gap: var(--lib-game-action-bar-gap, 4px);
        }
        /* The strip's viewport is contain: inline-size, so it always takes
           its container's width. A bar is shrink-to-fit (inline, or absolute
           when anchored), where that would leave it no width at all, so here
           the viewport sizes to the items and the bar's max-width is what
           starts the scroll. */
        .lib-game-action-bar > .lib-game-scroll-strip > .lib-game-scroll-strip__viewport {
            contain: none;
        }
        .lib-game-btn.lib-game-action-bar__item {
            box-sizing: border-box;
            width: max(
                var(--lib-game-action-bar-item-min, 44px),
                var(--lib-game-action-bar-item-size, var(--lib-game-action-bar-item-min, 44px))
            );
            height: max(
                var(--lib-game-action-bar-item-min, 44px),
                var(--lib-game-action-bar-item-size, var(--lib-game-action-bar-item-min, 44px))
            );
            padding: 0;
            justify-content: center;
            align-items: center;
            --lib-game-btn-padding: 0;
            --lib-game-btn-gap: 0;
        }
        .lib-game-action-bar__item > img,
        .lib-game-action-bar__item > lib-icon,
        .lib-game-action-bar__item > svg {
            display: block;
            flex: none;
            width: var(--lib-game-action-bar-icon-size, 28px);
            height: var(--lib-game-action-bar-icon-size, 28px);
            pointer-events: none;
        }
        /* A lib-icon draws its glyph at its own font size (1em), so the
           size goes there, and its box is 1em of it: an em icon size
           (resolved against the button's font) then means the same on all
           three. */
        .lib-game-action-bar__item > lib-icon {
            font-size: var(--lib-game-action-bar-icon-size, 28px);
            width: 1em;
            height: 1em;
        }
        .lib-game-action-bar__item > img {
            object-fit: contain;
            image-rendering: var(--lib-game-action-bar-icon-rendering, pixelated);
        }
    `,
    host: {
        class: 'lib-game-action-bar',
        '[attr.aria-label]': 'ariaLabel()',
        '[class.lib-game-action-bar--anchored]': 'anchor() !== null',
        '[attr.data-side]': 'position()?.side ?? null',
        '[style.left.px]': 'position()?.left ?? null',
        '[style.top.px]': 'position()?.top ?? null',
        '[style.visibility]': 'anchor() !== null && position() === null ? "hidden" : null',
        '(keydown)': 'onKeydown($event)',
        '(focusin)': 'onFocusin($event)',
    },
})
export class LibGameActionBarComponent {
    private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly dir = inject(Directionality, { optional: true });
    private readonly pad = inject(LibGamepadService);
    private readonly destroyRef = inject(DestroyRef);

    /** The toolbar's accessible name. */
    readonly ariaLabel = input.required<string>();
    /** The strip's back arrow tooltip (the arrows are hidden from assistive tech). */
    readonly prevLabel = input('Scroll back');
    /** The strip's forward arrow tooltip. */
    readonly nextLabel = input('Scroll on');
    /** Register the bar's own pad actions (see the class doc). Off by default. */
    readonly gamepad = input(false, { transform: booleanAttribute });
    /**
     * Place the bar above (or below) this point, or this box
     * (`LibGameActionBarRect`: centred on it, flipped below its bottom), of
     * its offset parent; `null` leaves it in flow.
     */
    readonly anchor = input<LibGameActionBarAnchor | null>(null);
    /** Space between the anchor and the bar, in CSS px. */
    readonly gap = input(LIB_GAME_ACTION_BAR_GAP, { transform: numberAttribute });

    /** Escape or B: the player is done with the bar. */
    readonly dismiss = output<void>();

    /** Every item, in content order, disabled ones included. */
    readonly items = contentChildren(LibGameActionBarItemDirective, { descendants: true });

    private readonly active = signal(-1);
    /**
     * The index (into `items`) of the item that holds the bar's Tab stop:
     * the first enabled one once rendered, then whichever last took focus.
     * -1 while there is none.
     */
    readonly activeIndex = this.active.asReadonly();

    private readonly size = signal<LibGameActionBarSize | null>(null);
    private readonly bounds = signal<LibGameActionBarBounds | null>(null);
    /** Where an anchored bar sits, once it has measured itself and its parent. */
    protected readonly position = computed(() => {
        const anchor = this.anchor();
        const size = this.size();
        const bounds = this.bounds();
        return anchor && size && bounds ? libGameActionBarPlacement(anchor, size, bounds, this.gap()) : null;
    });

    constructor() {
        afterNextRender(() => {
            if (this.active() === -1) this.active.set(this.enabledIndices()[0] ?? -1);
        });
        this.watchPlacement();
        this.wireGamepad();
    }

    /** Focus the first enabled item. False when there is none. */
    focusFirst(): boolean {
        const enabled = this.enabledIndices();
        return enabled.length === 0 ? false : this.focusItem(enabled[0]);
    }

    /** Focus item `index` (content order). False when it does not exist or is disabled. */
    focusItem(index: number): boolean {
        const item = index < 0 ? undefined : this.items()[index];
        if (!item?.isEnabled()) return false;
        this.active.set(index);
        // focusin hands the Tab stop to it (the roving toolbar) and scrolls
        // the strip to it.
        item.element.focus();
        return true;
    }

    /**
     * Move focus `delta` enabled items on (negative: back), wrapping, in
     * content order (logical, so RTL is the caller's: a pad's "right" is
     * `-1` there). From no active item, a step forward lands on the first
     * and a step back on the last. False when nothing is enabled.
     */
    step(delta: number): boolean {
        const enabled = this.enabledIndices();
        if (enabled.length === 0) return false;
        const at = enabled.indexOf(this.active());
        const target =
            at === -1
                ? enabled[delta < 0 ? enabled.length - 1 : 0]
                : enabled[(((at + Math.trunc(delta)) % enabled.length) + enabled.length) % enabled.length];
        return this.focusItem(target!);
    }

    /** Press the active item (a native click, so its `(click)` runs). False when there is none, or it is disabled. */
    activateFocused(): boolean {
        const active = this.active();
        const item = active < 0 ? undefined : this.items()[active];
        if (!item?.isEnabled()) return false;
        item.element.click();
        return true;
    }

    protected onKeydown(event: KeyboardEvent): void {
        if (event.key !== 'Escape' || hasModifierKey(event)) return;
        this.dismiss.emit();
    }

    protected onFocusin(event: FocusEvent): void {
        const index = this.items().findIndex(item => item.element === event.target);
        if (index !== -1) this.active.set(index);
    }

    private enabledIndices(): number[] {
        const indices: number[] = [];
        this.items().forEach((item, index) => {
            if (item.isEnabled()) indices.push(index);
        });
        return indices;
    }

    /**
     * An anchored bar measures its own size and its offset parent's box
     * after it renders with a new anchor, and again whenever either resizes.
     */
    private watchPlacement(): void {
        let observed: Element | null = null;
        const observer =
            typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.measure());
        if (observer) observer.observe(this.host);
        this.destroyRef.onDestroy(() => observer?.disconnect());

        afterRenderEffect(() => {
            if (this.anchor() === null) return;
            untracked(() => {
                const parent = this.measure();
                if (observer && parent !== observed) {
                    if (observed) observer.unobserve(observed);
                    if (parent) observer.observe(parent);
                    observed = parent;
                }
            });
        });
    }

    /** Read the bar's size and its offset parent's box. Returns that parent. */
    private measure(): HTMLElement | null {
        if (this.anchor() === null) return null;
        const parent = this.host.offsetParent instanceof HTMLElement ? this.host.offsetParent : null;
        this.size.set({ width: this.host.offsetWidth, height: this.host.offsetHeight });
        this.bounds.set(
            parent
                ? { left: 0, top: 0, width: parent.clientWidth, height: parent.clientHeight }
                : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight },
        );
        return parent;
    }

    /** The opt-in pad wiring: registered and listened to only while `gamepad` is on. */
    private wireGamepad(): void {
        effect(onCleanup => {
            if (!this.gamepad()) return;
            untracked(() => {
                this.registerActions();
                this.pad.armConfirmGrace([LIB_GAME_ACTION_BAR_ACTIONS.CONFIRM, LIB_GAME_ACTION_BAR_ACTIONS.BACK]);
                const subscription = this.pad.buttonEvents().subscribe(event => {
                    if (event.type !== 'down') return;
                    const rtl = this.dir?.value === 'rtl';
                    switch (event.action) {
                        case LIB_GAME_ACTION_BAR_ACTIONS.LEFT:
                            this.step(rtl ? 1 : -1);
                            break;
                        case LIB_GAME_ACTION_BAR_ACTIONS.RIGHT:
                            this.step(rtl ? -1 : 1);
                            break;
                        case LIB_GAME_ACTION_BAR_ACTIONS.CONFIRM:
                            this.activateFocused();
                            break;
                        case LIB_GAME_ACTION_BAR_ACTIONS.BACK:
                            this.dismiss.emit();
                            break;
                    }
                });
                onCleanup(() => subscription.unsubscribe());
            });
        });
    }

    private registerActions(): void {
        this.pad.registerAction(LIB_GAME_ACTION_BAR_ACTIONS.LEFT, {
            keyboard: [],
            gamepad: { buttons: [LibGamepadButton.DPAD_LEFT], stick: ['left-left'] },
        });
        this.pad.registerAction(LIB_GAME_ACTION_BAR_ACTIONS.RIGHT, {
            keyboard: [],
            gamepad: { buttons: [LibGamepadButton.DPAD_RIGHT], stick: ['left-right'] },
        });
        this.pad.registerAction(LIB_GAME_ACTION_BAR_ACTIONS.CONFIRM, {
            keyboard: [],
            gamepad: { buttons: [LibGamepadButton.A] },
        });
        this.pad.registerAction(LIB_GAME_ACTION_BAR_ACTIONS.BACK, {
            keyboard: [],
            gamepad: { buttons: [LibGamepadButton.B] },
        });
    }
}
