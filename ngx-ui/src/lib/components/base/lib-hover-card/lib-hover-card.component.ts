import {
    ChangeDetectionStrategy,
    Component,
    Directive,
    ElementRef,
    ViewEncapsulation,
    inject,
    input,
    signal,
    viewChild,
} from '@angular/core';
import { createLibOverlay } from '../../../overlay/lib-overlay-controller';

/**
 * Rich hover/focus card (WCAG 1.4.13 compliant):
 *
 * - Opens on trigger hover **and** focus; the content is itself hoverable
 *   (moving the pointer from trigger to card keeps it open).
 * - Dismissible with Escape without moving pointer or focus (the card is a
 *   real overlay, so the CDK keyboard dispatcher hands Escape to it first).
 * - Click/Enter on the trigger **pins** the card: it persists until Escape /
 *   outside click, and focus moves into it so its actions are keyboard
 *   reachable — hover is never the only route to the actions.
 *
 * One card can serve many triggers (e.g. a carousel): each trigger re-anchors
 * it, and the host updates the content reactively.
 *
 * @example
 * ```html
 * <button [libHoverCardTrigger]="card" (pointerenter)="active.set(item)">…</button>
 * <lib-hover-card #card [ariaLabel]="active()?.label ?? ''">
 *     …details for active()…
 * </lib-hover-card>
 * ```
 */
@Component({
    selector: 'lib-hover-card',
    standalone: true,
    exportAs: 'libHoverCard',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div
            #panel
            class="lib-hover-card__panel"
            [class.lib-hover-card__panel--open]="isOpen()"
            role="dialog"
            [attr.aria-label]="ariaLabel() || null"
            (pointerenter)="cancelScheduledClose()"
            (pointerleave)="scheduleClose()"
            (focusin)="cancelScheduledClose()">
            <ng-content />
        </div>
    `,
    styleUrl: './lib-hover-card.component.scss',
})
export class LibHoverCardComponent {
    /** Accessible name for the card (it's a non-modal dialog). */
    readonly ariaLabel = input('');

    /** Grace period before a hover-out actually closes (lets the pointer travel). */
    readonly closeDelay = input(250);

    private readonly panelRef = viewChild.required<ElementRef<HTMLElement>>('panel');

    private readonly _isOpen = signal(false);
    private readonly _pinned = signal(false);
    /** Whether the card is currently shown. */
    readonly isOpen = this._isOpen.asReadonly();
    /** Whether the card is pinned (persistent until Escape/outside click). */
    readonly pinned = this._pinned.asReadonly();

    private currentTrigger: HTMLElement | null = null;
    private closeTimer: ReturnType<typeof setTimeout> | null = null;

    private readonly overlay = createLibOverlay({
        panelClass: 'lib-hover-card-overlay',
        trapFocus: false,
        // Escape/outside handling comes from the overlay; hover-out closes
        // pass restoreFocus:false explicitly (the user is elsewhere).
        initialFocus: 'none',
        onClosed: () => {
            this._isOpen.set(false);
            this._pinned.set(false);
            this.currentTrigger = null;
        },
    });

    /** Open (or re-anchor) the card from a trigger element. */
    openFrom(trigger: HTMLElement, opts: { pin?: boolean } = {}): void {
        this.cancelScheduledClose();
        if (this._isOpen() && this.currentTrigger !== trigger) {
            // Re-anchor: close silently and reopen at the new trigger.
            this.overlay.close({ restoreFocus: false });
        }
        if (!this._isOpen()) {
            this.currentTrigger = trigger;
            this._isOpen.set(true);
            this.overlay.open({ trigger, element: this.panelRef().nativeElement });
        }
        if (opts.pin) {
            this._pinned.set(true);
            this.focusFirstTabbable();
        }
    }

    /** Pin toggle for click/Enter on the trigger. */
    togglePin(trigger: HTMLElement): void {
        if (this._isOpen() && this._pinned() && this.currentTrigger === trigger) {
            this.close();
            return;
        }
        this.openFrom(trigger, { pin: true });
    }

    /** Close now (restores focus to the trigger when pinned). */
    close(): void {
        this.cancelScheduledClose();
        this.overlay.close({ restoreFocus: this._pinned() });
    }

    /** Close after the grace period — unless pinned or re-entered. */
    scheduleClose(): void {
        if (!this._isOpen() || this._pinned()) return;
        this.cancelScheduledClose();
        this.closeTimer = setTimeout(() => {
            this.closeTimer = null;
            // Never yank focus on a hover-out; also skip if focus made it
            // into the card in the meantime.
            if (this.panelRef().nativeElement.contains(document.activeElement)) return;
            if (!this._pinned()) this.overlay.close({ restoreFocus: false });
        }, this.closeDelay());
    }

    cancelScheduledClose(): void {
        if (this.closeTimer !== null) {
            clearTimeout(this.closeTimer);
            this.closeTimer = null;
        }
    }

    private focusFirstTabbable(): void {
        // Defer a frame so the lifted panel has rendered its bindings.
        requestAnimationFrame(() => {
            const tabbable = this.panelRef().nativeElement.querySelector<HTMLElement>(
                '[tabindex="0"], button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
            );
            tabbable?.focus({ preventScroll: true });
        });
    }
}

/**
 * Wires a trigger element to a {@link LibHoverCardComponent}: hover/focus
 * open the card, click/Enter pins it, leaving schedules the graceful close.
 */
@Directive({
    selector: '[libHoverCardTrigger]',
    standalone: true,
    exportAs: 'libHoverCardTrigger',
    host: {
        'aria-haspopup': 'dialog',
        '[attr.aria-expanded]': 'card().isOpen()',
        '(pointerenter)': 'onPointerenter()',
        '(pointerleave)': 'card().scheduleClose()',
        '(focus)': 'onPointerenter()',
        '(blur)': 'card().scheduleClose()',
        '(click)': 'onClick()',
    },
})
export class LibHoverCardTriggerDirective {
    readonly card = input.required<LibHoverCardComponent>({ alias: 'libHoverCardTrigger' });
    private readonly el: HTMLElement = inject(ElementRef).nativeElement;

    protected onPointerenter(): void {
        this.card().openFrom(this.el);
    }

    protected onClick(): void {
        this.card().togglePin(this.el);
    }
}
