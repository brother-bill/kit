import {
    ChangeDetectionStrategy,
    Component,
    DOCUMENT,
    DestroyRef,
    ElementRef,
    Injector,
    ViewEncapsulation,
    afterNextRender,
    afterRenderEffect,
    booleanAttribute,
    inject,
    input,
    numberAttribute,
    output,
    untracked,
} from '@angular/core';
import { hasModifierKey } from '@angular/cdk/keycodes';
import {
    LIB_GAME_ACTION_BAR_GAP,
    type LibGameActionBarAnchor,
    type LibGameActionBarPoint,
    type LibGameActionBarRect,
} from '../lib-game-action-bar/lib-game-action-bar.placement';
import { libGameAnchoredPosition } from '../shared/lib-game-anchored-position';

/** How many renders `focusOnOpen` waits for an anchored card to show before giving up. */
const FOCUS_ON_OPEN_RENDERS = 3;

/** A point to anchor a popover to, in its offset parent's coordinates (the same shape the action bar takes). */
export type LibGamePopoverPoint = LibGameActionBarPoint;
/** A box to anchor a popover to: it centres on it, sits above its top and flips below its bottom. */
export type LibGamePopoverRect = LibGameActionBarRect;
/** What a popover is anchored to: a point, or a box. */
export type LibGamePopoverAnchor = LibGameActionBarAnchor;

/** The default space between the anchor and the popover's edge, in CSS px (the action bar's). */
export const LIB_GAME_POPOVER_GAP = LIB_GAME_ACTION_BAR_GAP;

/** What counts as a control when focus moves in on open. */
const FOCUSABLE = [
    'button',
    'a[href]',
    'input',
    'select',
    'textarea',
    'summary',
    '[contenteditable="true"]',
    '[tabindex]',
].join(', ');

/**
 * A small game-styled card anchored next to a point or a box (a sprite on
 * a canvas, a tile, a piece): a player card, a tile's details, a short
 * prompt. The host renders it while it is open (`@if`) and removes it to
 * close it; the card never hides itself.
 *
 * - **A non-modal dialog**: `role="dialog"`, no `aria-modal` (the game
 *   around it stays live and reachable), named by `ariaLabelledby` (the id
 *   of a heading inside it) or, failing that, `ariaLabel`.
 * - **Placement** is the action bar's (`libGameActionBarPlacement`): bind
 *   `anchor` to a point or a box in the coordinates of the card's offset
 *   parent (its nearest positioned ancestor's padding box) and it sits
 *   centred above it, flipped below (a box's bottom) when there is no room,
 *   clamped inside that parent. It is re-placed when the anchor changes
 *   and when the card or its parent resizes, and stays invisible until it
 *   has measured. `null` leaves it in flow.
 * - **Focus**: with `focusOnOpen` it moves to the first control inside on
 *   open (the card itself when there is none). On close (the host removing
 *   it), focus that was inside the card, or was dropped with it, returns to
 *   where it was before the card opened; focus the player has since taken
 *   elsewhere is left alone. `restoreFocus` turns the return off.
 * - **Dismissal**: Escape (no modifier) inside the card emits `dismiss`,
 *   and consumes the key so an enclosing screen does not close as well.
 *   `dismiss()` emits it from code, so a host that reads the pad can wire B
 *   to it.
 *
 * Sizes are in `em`, so the card follows the host's font size (an app's
 * font scale, 200% text). The entrance fade runs on the motion tokens and
 * is off under `prefers-reduced-motion`.
 *
 * Look, as custom properties on the host:
 *
 *   --lib-game-popover-bg            (default --lib-game-menu-bg, else Canvas)
 *   --lib-game-popover-color         (default --lib-game-menu-color, else CanvasText)
 *   --lib-game-popover-font-family   (default --lib-game-menu-font-family, else inherit)
 *   --lib-game-popover-border-width  (default 0.125em)
 *   --lib-game-popover-border-color  (default currentColor)
 *   --lib-game-popover-radius        (default 0.5em)
 *   --lib-game-popover-padding       (default 0.75em)
 *   --lib-game-popover-max-width     (default 20em; never wider than its parent)
 *   --lib-game-popover-shadow        (default a soft drop shadow)
 *   --lib-game-popover-z             (an anchored card's z-index; default 2)
 *
 * Its own focus ring (when the card itself holds focus) is the game ring,
 * `--lib-game-ring-*`; controls inside draw theirs (`libGameBtn`).
 *
 * @example
 * ```html
 * <div class="stage" style="position: relative">
 *   <canvas ...></canvas>
 *   @if (card(); as card) {
 *     <lib-game-popover [anchor]="card.box" ariaLabelledby="player-card-name" focusOnOpen (dismiss)="closeCard()">
 *       <h2 id="player-card-name">{{ card.name }}</h2>
 *       <p>{{ card.title }}</p>
 *       <button libGameBtn (click)="invite(card)">Invite</button>
 *     </lib-game-popover>
 *   }
 * </div>
 * ```
 */
@Component({
    selector: 'lib-game-popover',
    standalone: true,
    exportAs: 'libGamePopover',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<ng-content />`,
    styles: `
        .lib-game-popover {
            display: block;
            box-sizing: border-box;
            /* Its content's width, at most the max and its parent: a set
               width, so an anchored card wraps the same wherever it is
               placed (shrink-to-fit would narrow it near the right edge,
               and re-placing it would then move it again). */
            width: max-content;
            max-width: min(var(--lib-game-popover-max-width, 20em), 100%);
            padding: var(--lib-game-popover-padding, 0.75em);
            border: var(--lib-game-popover-border-width, 0.125em) solid
                var(--lib-game-popover-border-color, currentColor);
            border-radius: var(--lib-game-popover-radius, 0.5em);
            background: var(--lib-game-popover-bg, var(--lib-game-menu-bg, Canvas));
            color: var(--lib-game-popover-color, var(--lib-game-menu-color, CanvasText));
            font-family: var(--lib-game-popover-font-family, var(--lib-game-menu-font-family, inherit));
            box-shadow: var(--lib-game-popover-shadow, 0 0.25em 0.75em rgb(0 0 0 / 0.4));
            overflow-wrap: anywhere;
        }
        .lib-game-popover--anchored {
            position: absolute;
            z-index: var(--lib-game-popover-z, 2);
            /* Taller than its parent (long text at a large font): it is
               pinned to the parent's top and scrolls. */
            max-height: 100%;
            overflow-y: auto;
            animation: lib-game-popover-enter var(--ui-motion-duration-quick, 140ms)
                var(--ui-motion-ease-enter, ease-out) both;
        }
        .lib-game-popover--anchored[data-side='below'] {
            transform-origin: top center;
        }
        .lib-game-popover--anchored[data-side='above'] {
            transform-origin: bottom center;
        }
        .lib-game-popover:focus {
            outline: var(--lib-game-ring-width, 2px) solid
                var(--lib-game-ring-color, var(--lib-game-btn-focus-ring, currentColor));
            outline-offset: var(--lib-game-ring-offset, -3px);
        }
        .lib-game-popover > :first-child {
            margin-top: 0;
        }
        .lib-game-popover > :last-child {
            margin-bottom: 0;
        }
        @keyframes lib-game-popover-enter {
            from {
                opacity: 0;
                transform: scale(0.96);
            }
        }
        @media (prefers-reduced-motion: reduce) {
            .lib-game-popover--anchored {
                animation: none;
            }
        }
        @media (forced-colors: active) {
            .lib-game-popover {
                border-color: CanvasText;
            }
            .lib-game-popover:focus {
                outline-color: Highlight;
            }
        }
    `,
    host: {
        class: 'lib-game-popover',
        role: 'dialog',
        tabindex: '-1',
        '[attr.aria-labelledby]': 'ariaLabelledby()',
        '[attr.aria-label]': 'ariaLabelledby() ? null : ariaLabel()',
        '[class.lib-game-popover--anchored]': 'anchor() !== null',
        '[attr.data-side]': 'position()?.side ?? null',
        '[style.left.px]': 'position()?.left ?? null',
        '[style.top.px]': 'position()?.top ?? null',
        '[style.visibility]': 'anchor() !== null && position() === null ? "hidden" : null',
        '(keydown)': 'onKeydown($event)',
    },
})
export class LibGamePopoverComponent {
    private readonly host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly document = inject(DOCUMENT);

    /**
     * Place the card above (or below) this point, or this box
     * (`LibGamePopoverRect`: centred on it, flipped below its bottom), of
     * its offset parent; `null` leaves it in flow.
     */
    readonly anchor = input<LibGamePopoverAnchor | null>(null);
    /** The id of the element that names the dialog (a heading inside it). */
    readonly ariaLabelledby = input<string | null>(null);
    /** The dialog's name when nothing inside names it (ignored with `ariaLabelledby`). */
    readonly ariaLabel = input<string | null>(null);
    /** Move focus to the first control inside when the card opens. Off by default: the game keeps focus. */
    readonly focusOnOpen = input(false, { transform: booleanAttribute });
    /** Return focus to where it was when the card closes (see the class doc). On by default. */
    readonly restoreFocus = input(true, { transform: booleanAttribute });
    /** Space between the anchor and the card, in CSS px. */
    readonly gap = input(LIB_GAME_POPOVER_GAP, { transform: numberAttribute });

    /** Escape, or `dismiss()`: the player is done with the card. The host closes it. */
    // The event is `dismiss`, and so is the method that emits it: one name
    // for "the player is done", from the template and from code.
    // eslint-disable-next-line @angular-eslint/no-output-rename
    readonly dismissed = output<void>({ alias: 'dismiss' });

    /** Where an anchored card sits, once it has measured itself and its parent. */
    protected readonly position = libGameAnchoredPosition(this.host, this.anchor, this.gap);

    /** What held focus when the card opened: where focus returns on close. */
    private readonly opener: HTMLElement | null;

    constructor() {
        const active = this.document.activeElement;
        this.opener = active instanceof HTMLElement && active !== this.document.body ? active : null;

        // Focus moves in once the card is shown: an anchored card is
        // visibility: hidden until placed, and a browser will not focus
        // anything in it until then (jsdom will, which hid this). Placement
        // is measured in an after-render pass, so the pass that first sees
        // a position still has the hidden style on the host: the binding
        // that lifts it is only written by the render after. So the move is
        // made after the NEXT render, and checked against the DOM itself.
        const injector = inject(Injector);
        let opened = false;
        afterRenderEffect(() => {
            const shown = this.anchor() === null || this.position() !== null;
            if (!shown || opened) return;
            opened = true;
            untracked(() => {
                if (this.focusOnOpen()) this.focusWhenShown(injector, FOCUS_ON_OPEN_RENDERS);
            });
        });

        inject(DestroyRef).onDestroy(() => this.returnFocus());
    }

    /** Emit `dismiss`, as Escape does: for a host wiring the pad's B (or any other way out) to the card. */
    dismiss(): void {
        this.dismissed.emit();
    }

    /** Focus the first control inside, or the card itself when there is none. */
    focusFirst(): void {
        const first = Array.from(this.host.querySelectorAll<HTMLElement>(FOCUSABLE)).find(isTabbable);
        (first ?? this.host).focus();
    }

    /**
     * Focus the first control once the host is no longer hidden, waiting a
     * render at a time (`renders` at most: a card that never shows takes
     * no focus rather than waiting forever).
     */
    private focusWhenShown(injector: Injector, renders: number): void {
        afterNextRender(
            () => {
                if (!this.host.isConnected) return;
                if (this.host.style.visibility !== 'hidden') this.focusFirst();
                else if (renders > 1) this.focusWhenShown(injector, renders - 1);
            },
            { injector },
        );
    }

    protected onKeydown(event: KeyboardEvent): void {
        if (event.key !== 'Escape' || hasModifierKey(event)) return;
        event.preventDefault();
        event.stopPropagation();
        this.dismiss();
    }

    /**
     * On close: focus inside the card, or dropped to the body when the card
     * left the page, goes back to its opener; focus the player moved
     * elsewhere stays there.
     */
    private returnFocus(): void {
        if (!this.restoreFocus() || !this.opener?.isConnected) return;
        const active = this.document.activeElement;
        const lost = active === null || active === this.document.body || this.host.contains(active);
        if (lost) this.opener.focus();
    }
}

/** Can the player Tab to it: enabled, not taken out of the order, not inside something hidden or inert. */
function isTabbable(element: HTMLElement): boolean {
    if (element.tabIndex < 0) return false;
    if ((element as HTMLButtonElement).disabled) return false;
    if (element instanceof HTMLInputElement && element.type === 'hidden') return false;
    return element.closest('[hidden], [inert]') === null;
}
