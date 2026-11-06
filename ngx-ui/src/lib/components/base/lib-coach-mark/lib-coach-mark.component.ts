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
import { LibIconComponent } from '../lib-icon/lib-icon.component';

/**
 * How a coach mark closed:
 * - `'next'` — the primary action (`nextLabel`), e.g. "Got it" or "Next".
 * - `'skip'` — the Skip button: the user wants no more tips.
 * - `'close'` — the close (×) button, shown when `closeLabel` is set.
 * - `'escape'` — Escape, from inside the callout or anywhere on the page.
 * - `'target'` — the user clicked the thing the mark points at, i.e. did it.
 */
export type LibCoachMarkCloseReason = 'next' | 'skip' | 'close' | 'escape' | 'target';

/**
 * The edge of the callout its arrow sits on, physical: the side facing the
 * target. `'top'` means the callout is below the target.
 */
export type LibCoachMarkArrowEdge = 'top' | 'bottom' | 'left' | 'right';

/** Gap between the target and the ring, px. */
const RING_GAP = 4;

/** Gap between the target and the callout, px: room for the ring and the arrow. */
const CALLOUT_GAP = 14;

/**
 * Keep the arrow this far from the callout's ends, px: clear of its 12px
 * corners, with room for the arrow's own half-width.
 */
const ARROW_INSET = 20;

/**
 * Where the callout goes, in order: centered below the target, above it,
 * then beside it — after it in reading order (as in tab order), then before.
 * CDK mirrors `start` and `end` right-to-left but never `offsetX`, so the
 * side gaps are mirrored here, or an RTL callout would overlap its target.
 */
function calloutPositions(rtl: boolean): ConnectedPosition[] {
    const gap = rtl ? -CALLOUT_GAP : CALLOUT_GAP;
    return [
        { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: CALLOUT_GAP },
        { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -CALLOUT_GAP },
        { originX: 'end', originY: 'center', overlayX: 'start', overlayY: 'center', offsetX: gap },
        { originX: 'start', originY: 'center', overlayX: 'end', overlayY: 'center', offsetX: -gap },
    ];
}

/** The callout edge that faces the target, for the position CDK picked. */
function arrowEdgeFor(position: ConnectedPosition, rtl: boolean): LibCoachMarkArrowEdge {
    if (position.overlayY === 'top' && position.originY === 'bottom') return 'top';
    if (position.overlayY === 'bottom' && position.originY === 'top') return 'bottom';
    // Beside the target: its start edge faces the target when it comes after.
    const startEdge = rtl ? 'right' : 'left';
    const endEdge = rtl ? 'left' : 'right';
    return position.overlayX === 'start' ? startEdge : endEdge;
}

/**
 * One step of a first-run tour: a pulsing ring (optionally a spotlight that
 * dims the rest of the page) around a target element, and a small callout
 * beside it with a label, a Skip button and an optional primary action.
 * A multi-step tour is the consumer chaining marks on `(closed)`, with
 * `stepLabel` saying where the user is ("1 of 3").
 *
 * The callout goes below the target, else above, else beside it — after it
 * in reading order, else before — and an arrow on the facing edge points at
 * the target's center, even when the callout is pushed along to stay on
 * screen. Right-to-left is the target's own direction (`:dir(rtl)`), so a
 * mark in an RTL subtree of an LTR page mirrors too. The callout is portaled
 * to the end of <body>, out of that subtree, so it takes the target's
 * direction and `lang` along (WCAG 3.1.2).
 *
 * Accessibility (non-modal: the page stays usable, the target clickable):
 *
 * - The callout is a `role="dialog"` with `aria-modal="false"`, named by
 *   the label and described by the body, then the step label. With
 *   `autoFocus` (default) focus moves to its primary action on open, so the
 *   screen reader reads the label and Skip is one keystroke away. Without
 *   it, focus stays put and the label, body and step are announced through
 *   a polite live region.
 * - The ring and the arrow are `aria-hidden`: decoration.
 * - Escape closes it from anywhere — the CDK keyboard dispatcher hands the
 *   key to the topmost overlay — so it can never trap a keyboard user.
 * - In tab order the callout comes right after the target, though it is
 *   portaled to the end of <body>: Tab on the target enters it, Shift+Tab
 *   before its first button returns to the target, and Tab past its last
 *   moves on to whatever follows the target on the page. The mark stays up.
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
    imports: [LibBtnDirective, LibIconComponent],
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
            [attr.data-arrow]="arrowEdge()"
            [attr.lang]="lang()"
            role="dialog"
            aria-modal="false"
            [attr.aria-labelledby]="labelId"
            [attr.aria-describedby]="stepLabel() ? bodyId + ' ' + stepId : bodyId"
            (keydown)="onPanelKeydown($event)">
            <div class="lib-coach-mark__arrow" aria-hidden="true"></div>
            <div class="lib-coach-mark__header">
                <p class="lib-coach-mark__label" [id]="labelId">{{ label() }}</p>
                @if (closeLabel()) {
                    <button
                        type="button"
                        libBtn="neutral"
                        appearance="icon"
                        size="sm"
                        class="lib-coach-mark__close"
                        [attr.aria-label]="closeLabel()"
                        (click)="finish('close')">
                        <lib-icon name="close" />
                    </button>
                }
            </div>
            <div #body class="lib-coach-mark__body" [id]="bodyId"><ng-content /></div>
            <div class="lib-coach-mark__actions">
                @if (stepLabel()) {
                    <span class="lib-coach-mark__step" [id]="stepId">{{ stepLabel() }}</span>
                }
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
    /** Where this step is in its tour, e.g. "1 of 3". Shown beside the actions; none when empty. */
    readonly stepLabel = input('');
    /** Text of the Skip button. */
    readonly skipLabel = input('Skip');
    /** Text of the primary action ("Got it", "Next"). No primary button when empty. */
    readonly nextLabel = input('');
    /** Accessible name of a close (×) button in the corner. No close button when empty. */
    readonly closeLabel = input('');
    /** Dim everything but the target. The page stays clickable either way. */
    readonly spotlight = input(false);
    /** Move focus into the callout on open. Off, the label and body are announced instead. */
    readonly autoFocus = input(true);

    /** Emitted once per close, with why. Not emitted when `open` is set false. */
    readonly closed = output<LibCoachMarkCloseReason>();

    private readonly panelRef = viewChild.required<ElementRef<HTMLElement>>('panel');
    private readonly ringRef = viewChild.required<ElementRef<HTMLElement>>('ring');
    private readonly bodyRef = viewChild.required<ElementRef<HTMLElement>>('body');

    private readonly cdkOverlay = inject(Overlay);
    private readonly announcer = inject(LiveAnnouncer);
    private readonly injector = inject(Injector);
    private readonly idGenerator = inject(_IdGenerator);

    protected readonly labelId = this.idGenerator.getId('lib-coach-mark-label-');
    protected readonly bodyId = this.idGenerator.getId('lib-coach-mark-body-');
    protected readonly stepId = this.idGenerator.getId('lib-coach-mark-step-');

    /** The target's language, carried into the portaled callout. */
    protected readonly lang = signal<string | null>(null);

    private readonly _arrowEdge = signal<LibCoachMarkArrowEdge>('top');
    /** The callout edge its arrow is on: the side facing the target. */
    readonly arrowEdge = this._arrowEdge.asReadonly();

    private readonly _isOpen = signal(false);
    /** Whether the mark is on screen (open and its target present). */
    readonly isOpen = this._isOpen.asReadonly();

    private shownOn: HTMLElement | null = null;
    /** Whether the target was right-to-left when shown. */
    private rtl = false;
    private ringOverlay: OverlayRef | null = null;
    private resizeObserver: ResizeObserver | null = null;
    private paneObserver: MutationObserver | null = null;
    private removeTargetListeners: (() => void) | null = null;
    /** Set by our own close paths; the controller's only own close is Escape. */
    private closingReason: LibCoachMarkCloseReason | null = null;

    private readonly callout = createLibOverlay({
        panelClass: 'lib-coach-mark-overlay',
        onPositionChange: position => {
            this._arrowEdge.set(arrowEdgeFor(position, this.rtl));
            this.placeArrow();
        },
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
        if (document.activeElement !== edge || !this.shownOn) return;
        // Back before the first button is the target; on past the last is
        // what follows the target, not the target again, which would loop.
        const next = event.shiftKey
            ? this.shownOn
            : nextTabbable(this.shownOn, this.panelRef().nativeElement);
        if (!next) return;
        event.preventDefault();
        next.focus();
    }

    /** Tab on the target enters the callout: it is next in tab order. */
    private onTargetKeydown(event: KeyboardEvent): void {
        if (event.key !== 'Tab' || event.shiftKey || !this._isOpen()) return;
        const first = this.panelRef().nativeElement.querySelector<HTMLElement>('button');
        if (!first) return;
        event.preventDefault();
        first.focus();
    }

    private resolveTarget(): HTMLElement | null {
        const t = this.target();
        return t instanceof ElementRef ? t.nativeElement : t;
    }

    private show(target: HTMLElement): void {
        this.shownOn = target;
        this.rtl = target.matches(':dir(rtl)');
        this.lang.set(target.closest('[lang]')?.getAttribute('lang') ?? null);
        this._arrowEdge.set('top');
        this._isOpen.set(true);
        this.openRing(target);
        const panel = this.panelRef().nativeElement;
        this.callout.open({
            trigger: target,
            element: panel,
            direction: this.rtl ? 'rtl' : 'ltr',
            positions: calloutPositions(this.rtl),
        });
        // A side change is reported (onPositionChange); a push along the same
        // side, to keep the callout on screen as the viewport or target
        // changes, is not. The pane's inline position is what moves either way.
        const pane = panel.parentElement;
        if (pane && typeof MutationObserver !== 'undefined') {
            this.paneObserver = new MutationObserver(() => this.placeArrow());
            this.paneObserver.observe(pane, { attributes: true, attributeFilter: ['style'] });
        }

        const onClick = (): void => this.finish('target');
        const onKeydown = (event: KeyboardEvent): void => this.onTargetKeydown(event);
        target.addEventListener('click', onClick);
        target.addEventListener('keydown', onKeydown);
        this.removeTargetListeners = () => {
            target.removeEventListener('click', onClick);
            target.removeEventListener('keydown', onKeydown);
        };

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
            void this.announcer.announce(this.announcement(), 'polite');
        }
    }

    /** The label, then the body and step as sentences, as focus would have read them. */
    private announcement(): string {
        const parts = [this.label(), this.bodyRef().nativeElement.textContent, this.stepLabel()]
            .map(part => part.replace(/\s+/g, ' ').trim())
            .filter(Boolean);
        return parts.reduce((text, part) =>
            /[.!?。！？]$/.test(text) ? `${text} ${part}` : `${text}. ${part}`,
        );
    }

    /**
     * Slide the arrow along its edge to point at the target's center: the
     * callout is centered on the target until it is pushed to stay on screen.
     * Unmeasurable (not laid out), the stylesheet's center stands.
     */
    private placeArrow(): void {
        const target = this.shownOn;
        if (!target) return;
        const panel = this.panelRef().nativeElement;
        const box = panel.getBoundingClientRect();
        const aim = target.getBoundingClientRect();
        const edge = this._arrowEdge();
        const vertical = edge === 'left' || edge === 'right';
        const length = vertical ? box.height : box.width;
        if (length <= ARROW_INSET * 2) {
            panel.style.removeProperty('--lib-coach-mark-arrow-at');
            return;
        }
        // From the padding edge: the arrow's containing block.
        const at = vertical
            ? aim.top + aim.height / 2 - box.top - panel.clientTop
            : aim.left + aim.width / 2 - box.left - panel.clientLeft;
        const clamped = Math.min(Math.max(at, ARROW_INSET), length - ARROW_INSET);
        panel.style.setProperty('--lib-coach-mark-arrow-at', `${clamped}px`);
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
        this.removeTargetListeners?.();
        this.removeTargetListeners = null;
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        this.paneObserver?.disconnect();
        this.paneObserver = null;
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
                // Re-center the callout (and so its arrow) on the new size.
                this.callout.updatePosition();
            });
            this.resizeObserver.observe(target);
        }
    }
}

const TABBABLE =
    'a[href], area[href], button, input, select, textarea, iframe, summary, [tabindex], [contenteditable="true"]';

/**
 * The first element after `from` in document order that Tab would reach,
 * outside `skip` (the portaled callout) and `from` itself. Positive
 * tabindex is not reordered: nothing in these apps uses it.
 */
function nextTabbable(from: HTMLElement, skip: HTMLElement): HTMLElement | null {
    for (const el of Array.from(from.ownerDocument.querySelectorAll<HTMLElement>(TABBABLE))) {
        if (from.contains(el) || skip.contains(el)) continue;
        if (!(from.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
        if (el.tabIndex < 0 || (el as HTMLButtonElement).disabled) continue;
        if (el.closest('[hidden], [inert]')) continue;
        if (typeof el.checkVisibility === 'function' && !el.checkVisibility()) continue;
        return el;
    }
    return null;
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
