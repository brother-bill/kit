import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    Injector,
    input,
    model,
    output,
    signal,
    untracked,
    viewChild,
    ViewEncapsulation,
} from '@angular/core';
import { LiveAnnouncer, _IdGenerator } from '@angular/cdk/a11y';
import { Overlay, type ConnectedPosition, type OverlayRef } from '@angular/cdk/overlay';
import { DomPortal } from '@angular/cdk/portal';
import { createLibOverlay } from '../../../overlay/lib-overlay-controller';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';

/**
 * How a coach mark closed:
 * - `'next'` — the primary action (`nextLabel`), e.g. "Got it" or "Next".
 * - `'skip'` — the Skip button: the user wants no more tips.
 * - `'escape'` — Escape, from inside the callout or anywhere on the page.
 * - `'target'` — the user clicked the thing the mark points at, i.e. did it.
 */
export type LibCoachMarkCloseReason = 'next' | 'skip' | 'escape' | 'target';

/** Gap between the target and the ring, px. */
const RING_GAP = 4;

/** The callout sits centered below the target, or above when there's no room. */
const CALLOUT_POSITIONS: ConnectedPosition[] = [
    { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 14 },
    { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -14 },
];

/**
 * One step of a first-run tour: a pulsing ring (optionally a spotlight that
 * dims the rest of the page) around a target element, and a small callout
 * beside it with a label, a Skip button and an optional primary action.
 * A multi-step tour is the consumer chaining marks on `(closed)`.
 *
 * Accessibility (non-modal: the page stays usable, the target clickable):
 *
 * - The callout is a `role="dialog"` named by the label. With `autoFocus`
 *   (default) focus moves to its primary action on open, so the screen
 *   reader reads the label and Skip is one keystroke away. Without it, focus
 *   stays put and the label is announced through a polite live region.
 * - Escape closes it from anywhere — the CDK keyboard dispatcher hands the
 *   key to the topmost overlay — so it can never trap a keyboard user.
 * - Tab past the last button, or Shift+Tab before the first, moves to the
 *   target rather than off the end of the page (the callout is portaled to
 *   the end of <body>); the mark stays up, and Tab goes on from there.
 * - Closing with focus inside the callout returns focus to the target, the
 *   thing the tip was about; with focus elsewhere, closing leaves it there.
 * - The pulse loops on `--ui-motion-loops`, so reduced motion leaves a
 *   static ring; Skip is the WCAG 2.2.2 mechanism to stop it.
 *
 * @example
 * ```html
 * <button #addAccount libBtn="primary" appearance="filled">Add an account</button>
 * <lib-coach-mark
 *     [target]="addAccount"
 *     [(open)]="showTip"
 *     label="Start here: add the account you spend from."
 *     nextLabel="Got it"
 *     (closed)="tour.markSeen($event)" />
 * ```
 */
@Component({
    selector: 'lib-coach-mark',
    standalone: true,
    exportAs: 'libCoachMark',
    imports: [LibBtnDirective],
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div
            #ring
            class="lib-coach-mark__ring"
            [class.lib-coach-mark__ring--spotlight]="spotlight()"
            aria-hidden="true"></div>
        <div
            #panel
            class="lib-coach-mark__panel"
            [class.lib-coach-mark__panel--open]="isOpen()"
            role="dialog"
            [attr.aria-labelledby]="labelId"
            [attr.aria-describedby]="bodyId"
            (keydown)="onPanelKeydown($event)">
            <p class="lib-coach-mark__label" [id]="labelId">{{ label() }}</p>
            <div class="lib-coach-mark__body" [id]="bodyId"><ng-content /></div>
            <div class="lib-coach-mark__actions">
                <button
                    type="button"
                    libBtn="neutral"
                    appearance="text"
                    size="sm"
                    class="lib-coach-mark__skip"
                    (click)="finish('skip')">
                    {{ skipLabel() }}
                </button>
                @if (nextLabel()) {
                    <button
                        type="button"
                        libBtn="primary"
                        appearance="filled"
                        size="sm"
                        class="lib-coach-mark__next"
                        (click)="finish('next')">
                        {{ nextLabel() }}
                    </button>
                }
            </div>
        </div>
    `,
    styleUrl: './lib-coach-mark.component.scss',
})
export class LibCoachMarkComponent {
    /** The element the mark points at. Nothing shows until it is set. */
    readonly target = input<HTMLElement | ElementRef<HTMLElement> | null>(null);
    /** Whether the mark is showing. Two-way: closing sets it back to `false`. */
    readonly open = model(false);
    /** The tip: shown in the callout, its accessible name, and what is announced. */
    readonly label = input.required<string>();
    /** Text of the Skip button. */
    readonly skipLabel = input('Skip');
    /** Text of the primary action ("Got it", "Next"). No primary button when empty. */
    readonly nextLabel = input('');
    /** Dim everything but the target. The page stays clickable either way. */
    readonly spotlight = input(false);
    /** Move focus into the callout on open. Off, the label is announced instead. */
    readonly autoFocus = input(true);

    /** Emitted once per close, with why. Not emitted when `open` is set false. */
    readonly closed = output<LibCoachMarkCloseReason>();

    private readonly panelRef = viewChild.required<ElementRef<HTMLElement>>('panel');
    private readonly ringRef = viewChild.required<ElementRef<HTMLElement>>('ring');

    private readonly cdkOverlay = inject(Overlay);
    private readonly announcer = inject(LiveAnnouncer);
    private readonly injector = inject(Injector);
    private readonly idGenerator = inject(_IdGenerator);

    protected readonly labelId = this.idGenerator.getId('lib-coach-mark-label-');
    protected readonly bodyId = this.idGenerator.getId('lib-coach-mark-body-');

    private readonly _isOpen = signal(false);
    /** Whether the mark is on screen (open and its target present). */
    readonly isOpen = this._isOpen.asReadonly();

    private shownOn: HTMLElement | null = null;
    private ringOverlay: OverlayRef | null = null;
    private resizeObserver: ResizeObserver | null = null;
    private removeTargetClick: (() => void) | null = null;
    /** Set by our own close paths; the controller's only own close is Escape. */
    private closingReason: LibCoachMarkCloseReason | null = null;

    private readonly callout = createLibOverlay({
        panelClass: 'lib-coach-mark-overlay',
        positions: CALLOUT_POSITIONS,
        // Non-modal: the target must stay reachable. Edges are handled in
        // onPanelKeydown (they lead to the target, and keep the mark open).
        trapFocus: false,
        // A tip persists until it is acted on; clicking elsewhere is not that.
        closeOnOutsidePointer: false,
        // Focus moves after render (autoFocus) and back only when it was
        // inside the callout — see finish() and onCalloutClosed().
        initialFocus: 'none',
        restoreFocus: false,
        onClosed: () => this.onCalloutClosed(),
    });

    constructor() {
        effect(() => {
            const el = this.resolveTarget();
            const wanted = this.open();
            untracked(() => {
                if (wanted && el) {
                    if (this.shownOn !== el) {
                        this.hide();
                        this.show(el);
                    }
                } else {
                    this.hide();
                }
            });
        });
        inject(DestroyRef).onDestroy(() => this.hide());
    }

    /** Close as if the primary action was chosen (for a consumer's own UI). */
    complete(): void {
        this.finish('next');
    }

    protected finish(reason: LibCoachMarkCloseReason): void {
        if (!this._isOpen()) return;
        const target = this.shownOn;
        const focusWasInside = this.panelRef().nativeElement.contains(document.activeElement);
        this.closingReason = reason;
        // Move focus out BEFORE the pane is disposed, so it never drops to <body>.
        if (focusWasInside) target?.focus();
        this.callout.close({ restoreFocus: false });
    }

    protected onPanelKeydown(event: KeyboardEvent): void {
        if (event.key === 'Escape') {
            // Handle it here so focus goes back to the target, and consume it
            // so the overlay underneath (a dialog) does not also close.
            event.preventDefault();
            event.stopPropagation();
            this.finish('escape');
            return;
        }
        if (event.key !== 'Tab') return;
        const buttons = Array.from(
            this.panelRef().nativeElement.querySelectorAll<HTMLElement>('button'),
        );
        const edge = event.shiftKey ? buttons[0] : buttons[buttons.length - 1];
        if (document.activeElement !== edge) return;
        event.preventDefault();
        this.shownOn?.focus();
    }

    private resolveTarget(): HTMLElement | null {
        const t = this.target();
        return t instanceof ElementRef ? t.nativeElement : t;
    }

    private show(target: HTMLElement): void {
        this.shownOn = target;
        this._isOpen.set(true);
        this.openRing(target);
        this.callout.open({ trigger: target, element: this.panelRef().nativeElement });

        const onClick = (): void => this.finish('target');
        target.addEventListener('click', onClick);
        this.removeTargetClick = () => target.removeEventListener('click', onClick);

        if (this.autoFocus()) {
            // The panel is display:none until the open class renders.
            afterNextRender(
                () => {
                    if (!this._isOpen()) return;
                    const panel = this.panelRef().nativeElement;
                    const next = panel.querySelector<HTMLElement>('.lib-coach-mark__next');
                    (next ?? panel.querySelector<HTMLElement>('.lib-coach-mark__skip'))?.focus({
                        preventScroll: true,
                    });
                },
                { injector: this.injector },
            );
        } else {
            void this.announcer.announce(this.label(), 'polite');
        }
    }

    /** Tear down without emitting: the consumer closed it, or the target went away. */
    private hide(): void {
        if (!this.shownOn) return;
        // Tear down first: onCalloutClosed() then sees nothing open and
        // emits nothing.
        this.closingReason = null;
        this.teardown();
        this.callout.close({ restoreFocus: false });
    }

    private onCalloutClosed(): void {
        // Escape pressed with focus outside the callout (the dispatcher's
        // path) arrives here with no reason set — and no focus to move.
        const reason = this.closingReason ?? 'escape';
        const wasUserClose = this.shownOn !== null && this._isOpen();
        this.closingReason = null;
        this.teardown();
        if (!wasUserClose) return;
        this.open.set(false);
        this.closed.emit(reason);
    }

    private teardown(): void {
        this.removeTargetClick?.();
        this.removeTargetClick = null;
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        this.ringOverlay?.dispose();
        this.ringOverlay = null;
        this.shownOn = null;
        this._isOpen.set(false);
    }

    /**
     * The ring is its own overlay pane, centered on the target and sized to
     * it, so it follows scrolling and resizing without listeners of ours. It
     * never takes pointer events or keyboard dispatch: it is decoration.
     */
    private openRing(target: HTMLElement): void {
        const ref = this.cdkOverlay.create({
            positionStrategy: this.cdkOverlay
                .position()
                .flexibleConnectedTo(target)
                .withPositions([
                    { originX: 'center', originY: 'center', overlayX: 'center', overlayY: 'center' },
                ])
                .withFlexibleDimensions(false)
                .withPush(false),
            scrollStrategy: this.cdkOverlay.scrollStrategies.reposition(),
            panelClass: 'lib-coach-mark-ring-pane',
            ...ringSize(target),
        });
        this.ringOverlay = ref;
        const ring = this.ringRef().nativeElement;
        ring.style.borderRadius = ringRadius(target);
        ref.attach(new DomPortal(ring));

        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver = new ResizeObserver(() => {
                ref.updateSize(ringSize(target));
                ref.updatePosition();
            });
            this.resizeObserver.observe(target);
        }
    }
}

function ringSize(target: HTMLElement): { width: number; height: number } {
    const rect = target.getBoundingClientRect();
    return { width: rect.width + RING_GAP * 2, height: rect.height + RING_GAP * 2 };
}

/** Follow the target's corners, grown by the gap so the ring stays concentric. */
function ringRadius(target: HTMLElement): string {
    const radius = parseFloat(getComputedStyle(target).borderTopLeftRadius) || 0;
    return `${radius + RING_GAP}px`;
}
