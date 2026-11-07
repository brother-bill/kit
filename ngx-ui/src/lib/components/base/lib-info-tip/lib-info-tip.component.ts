import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ViewEncapsulation,
    inject,
    input,
    signal,
    viewChild,
} from '@angular/core';
import type { ElementRef } from '@angular/core';
import { OVERLAY_DEFAULT_CONFIG, Overlay } from '@angular/cdk/overlay';
import type { ConnectedPosition } from '@angular/cdk/overlay';
import { createLibOverlay } from '../../../overlay/lib-overlay-controller';

export type LibInfoTipPosition = 'above' | 'below';

/** Gap (authored px) between the trigger and the bubble. */
const GAP = 6;

const ABOVE: ConnectedPosition = {
    originX: 'center',
    originY: 'top',
    overlayX: 'center',
    overlayY: 'bottom',
    offsetY: -GAP,
};
const BELOW: ConnectedPosition = {
    originX: 'center',
    originY: 'bottom',
    overlayX: 'center',
    overlayY: 'top',
    offsetY: GAP,
};
const BEFORE: ConnectedPosition = {
    originX: 'start',
    originY: 'center',
    overlayX: 'end',
    overlayY: 'center',
    offsetX: -GAP,
};

let nextId = 0;

/**
 * An "i" button that explains the thing beside it (a toggletip).
 *
 * For the detail most players skip, so a row can say only its name and keep
 * the long version one press away. The projected content is the explanation.
 *
 * - **Screen readers** get the explanation as the button's DESCRIPTION
 *   (`aria-describedby`), open or not, so nobody has to open it to hear it.
 *   The button's NAME is `label` ("About the Cabin"), never the bare "i".
 * - **Keyboard and pad**: the bubble shows while the button has focus, so
 *   moving the cursor onto it is enough. Enter, Space or the pad's confirm
 *   (a click) pins it open. Escape closes it and nothing else: CDK hands the
 *   key to the topmost overlay only, so a dialog under it stays open.
 * - **Mouse**: hovering shows it, and the pointer can travel onto the bubble
 *   (WCAG 1.4.13). A click pins it.
 * - **Touch**: a tap pins it, a second tap or a tap anywhere else closes it.
 *   Hover never fires for a finger, so nothing opens under it by accident.
 *
 * The bubble renders in the browser's top layer (`usePopover: true` on its
 * own `Overlay`), because a dialog that is itself a popover paints over
 * anything with a z-index. It is restyled by the `--lib-info-tip-*` custom
 * properties, set on `.lib-info-tip-overlay` (the pane is outside the host).
 * The trigger's own are set on the host: `--lib-info-tip-size`,
 * `--lib-info-tip-glyph-size`, `--lib-info-tip-glyph-color` and
 * `--lib-info-tip-glyph-font-size` (the "i", default 0.8em).
 *
 * @example
 * ```html
 * <span>Cabin</span>
 * <lib-info-tip label="About the Cabin">A 6 by 5 room with a back wall.</lib-info-tip>
 * ```
 */
@Component({
    selector: 'lib-info-tip',
    standalone: true,
    exportAs: 'libInfoTip',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    // The top layer, always: see the class comment.
    providers: [Overlay, { provide: OVERLAY_DEFAULT_CONFIG, useValue: { usePopover: true } }],
    template: `
        <button
            #trigger
            type="button"
            class="lib-info-tip__trigger"
            [attr.aria-label]="label()"
            [attr.aria-describedby]="panelId"
            [attr.aria-expanded]="isOpen()"
            (focus)="show()"
            (blur)="onBlur($event)"
            (pointerenter)="onPointerEnter($event)"
            (pointerleave)="scheduleHide()"
            (click)="toggle()">
            <span class="lib-info-tip__glyph" aria-hidden="true">i</span>
        </button>
        <div
            #panel
            class="lib-info-tip__panel"
            role="tooltip"
            [id]="panelId"
            [hidden]="!isOpen()"
            (pointerenter)="cancelHide()"
            (pointerleave)="scheduleHide()">
            <ng-content />
        </div>
    `,
    styles: `
        lib-info-tip {
            display: inline-flex;
            vertical-align: middle;
        }

        .lib-info-tip__trigger {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            box-sizing: border-box;
            /* A 24 CSS px floor (SC 2.5.8), whatever the zoom: the app's own
               target token when it has one. */
            inline-size: max(var(--lib-info-tip-size, 1.75em), var(--ui-target-min, 24px));
            block-size: max(var(--lib-info-tip-size, 1.75em), var(--ui-target-min, 24px));
            padding: 0;
            margin: 0;
            border: none;
            border-radius: 50%;
            background: transparent;
            color: inherit;
            font: inherit;
            cursor: pointer;
        }

        .lib-info-tip__glyph {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            box-sizing: border-box;
            inline-size: var(--lib-info-tip-glyph-size, 1.15em);
            block-size: var(--lib-info-tip-glyph-size, 1.15em);
            border: 1px solid currentColor;
            border-radius: 50%;
            font-family: Georgia, 'Times New Roman', serif;
            font-style: italic;
            font-weight: 700;
            /* An app with a smallest-text floor states it here (pmd-online:
               12 real px on a phone), since the "i" is a letter it reads. */
            font-size: var(--lib-info-tip-glyph-font-size, 0.8em);
            line-height: 1;
            color: var(--lib-info-tip-glyph-color, currentColor);
        }

        .lib-info-tip__panel {
            box-sizing: border-box;
            max-inline-size: var(--lib-info-tip-max-width, 20rem);
            padding: var(--lib-info-tip-padding, 0.5rem 0.625rem);
            border: var(--lib-info-tip-border, 1px solid rgb(255 255 255 / 0.3));
            border-radius: var(--lib-info-tip-radius, 6px);
            background: var(--lib-info-tip-bg, var(--ui-inverse-surface, #313033));
            color: var(--lib-info-tip-fg, var(--ui-inverse-on-surface, #f4eff4));
            font-family: var(--lib-info-tip-font-family, inherit);
            font-size: var(--lib-info-tip-font-size, 0.875rem);
            line-height: var(--lib-info-tip-line-height, 1.4);
            text-align: start;
            overflow-wrap: anywhere;
            box-shadow: 0 2px 8px rgb(0 0 0 / 0.35);
        }

        .lib-info-tip__panel[hidden] {
            display: none;
        }

        .lib-info-tip__panel > p {
            margin: 0;
        }

        .lib-info-tip__panel > p + p {
            margin-top: 0.4em;
        }
    `,
})
export class LibInfoTipComponent {
    /** The button's accessible name, e.g. "About the Cabin". Required: "i" names nothing. */
    readonly label = input.required<string>();

    /** Which side the bubble prefers; it flips when there is no room. */
    readonly position = input<LibInfoTipPosition>('above');

    /** Grace period (ms) for the pointer to travel from the button to the bubble. */
    readonly hideDelay = input(200);

    /** The id the button's `aria-describedby` points at. */
    readonly panelId = `lib-info-tip-${nextId++}`;

    private readonly triggerRef = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
    private readonly panelRef = viewChild.required<ElementRef<HTMLElement>>('panel');

    private readonly _isOpen = signal(false);
    private readonly _pinned = signal(false);
    /** Whether the bubble is showing. */
    readonly isOpen = this._isOpen.asReadonly();
    /** Whether a click, tap or confirm press holds it open. */
    readonly pinned = this._pinned.asReadonly();

    private hideTimer: ReturnType<typeof setTimeout> | null = null;

    /**
     * Handed to the controller BY REFERENCE: it reads `positions` on every
     * open, and `position` is an input, so it is not known yet here.
     */
    private readonly positions: ConnectedPosition[] = [ABOVE, BELOW, BEFORE];

    private readonly overlay = createLibOverlay({
        panelClass: 'lib-info-tip-overlay',
        trapFocus: false,
        initialFocus: 'none',
        // Focus never left the button, so there is nothing to restore.
        restoreFocus: false,
        closeOnOutsidePointer: 'pointerdown',
        positions: this.positions,
        onClosed: () => {
            this._isOpen.set(false);
            this._pinned.set(false);
        },
    });

    constructor() {
        inject(DestroyRef).onDestroy(() => this.cancelHide());
    }

    /** Show the bubble (a preview: a blur or pointer-out hides it again). */
    show(): void {
        this.cancelHide();
        if (this._isOpen()) return;
        this._isOpen.set(true);
        const wanted = this.position() === 'below' ? [BELOW, ABOVE, BEFORE] : [ABOVE, BELOW, BEFORE];
        this.positions.splice(0, this.positions.length, ...wanted);
        this.overlay.open({
            trigger: this.triggerRef().nativeElement,
            element: this.panelRef().nativeElement,
        });
    }

    /** Hide the bubble now, pinned or not. */
    hide(): void {
        this.cancelHide();
        if (this.overlay.isOpen()) this.overlay.close();
        this._isOpen.set(false);
        this._pinned.set(false);
    }

    /** Click, tap, Enter, Space or the pad's confirm: pin it, or close a pinned one. */
    toggle(): void {
        if (this._isOpen() && this._pinned()) {
            this.hide();
            return;
        }
        this.show();
        this._pinned.set(true);
    }

    protected onPointerEnter(event: PointerEvent): void {
        // A finger "hovers" on the tap that is about to toggle it.
        if (event.pointerType !== 'mouse') return;
        this.show();
    }

    protected onBlur(event: FocusEvent): void {
        const next = event.relatedTarget;
        if (next instanceof Node && this.panelRef().nativeElement.contains(next)) return;
        // Focus moved on (Tab, the d-pad, a click elsewhere): the bubble
        // describes the control that HAD it.
        this.hide();
    }

    protected scheduleHide(): void {
        if (!this._isOpen() || this._pinned()) return;
        if (document.activeElement === this.triggerRef().nativeElement) return;
        this.cancelHide();
        this.hideTimer = setTimeout(() => {
            this.hideTimer = null;
            if (!this._pinned()) this.hide();
        }, this.hideDelay());
    }

    protected cancelHide(): void {
        if (this.hideTimer !== null) {
            clearTimeout(this.hideTimer);
            this.hideTimer = null;
        }
    }
}
