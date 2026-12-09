import {
    DOCUMENT,
    DestroyRef,
    Directive,
    ElementRef,
    booleanAttribute,
    effect,
    inject,
    input,
    output,
    signal,
    untracked,
} from '@angular/core';
import { injectLibText } from '../../../providers/lib-default-strings';
import { LIB_GAMEPAD_CONFIG } from '../../../services/gamepad/lib-gamepad.config';
import { LibGamepadService } from '../../../services/gamepad/lib-gamepad.service';
import type { LibGamepadInput } from '../../../services/gamepad/lib-gamepad.types';
import { LibGamepadButton } from '../../../services/gamepad/lib-gamepad.types';

/** What a drag handle does to its panel: move it, or resize it. */
export type LibGameDragMode = 'move' | 'resize';

/** Movement since the drag began, in CSS px (right and down are positive). */
export interface LibGameDragDelta {
    dx: number;
    dy: number;
}

/** How a drag ended: `committed` false means "put it back where it started". */
export interface LibGameDragEnd {
    committed: boolean;
}

/**
 * How far (CSS px) a pressed pointer travels before the press becomes a drag.
 * Below it the press stays a click (which toggles grab mode).
 */
export const LIB_GAME_DRAG_THRESHOLD_PX = 4;

/** The arrow keys, as `aria-keyshortcuts` lists them. */
const ARROW_SHORTCUTS = 'ArrowUp ArrowDown ArrowLeft ArrowRight';

type Direction = readonly [x: -1 | 0 | 1, y: -1 | 0 | 1];

const KEY_DIRECTIONS: Readonly<Partial<Record<string, Direction>>> = {
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
};

const PAD_DIRECTIONS: Readonly<Partial<Record<number, Direction>>> = {
    [LibGamepadButton.DPAD_UP]: [0, -1],
    [LibGamepadButton.DPAD_DOWN]: [0, 1],
    [LibGamepadButton.DPAD_LEFT]: [-1, 0],
    [LibGamepadButton.DPAD_RIGHT]: [1, 0],
};

const STICK_DIRECTIONS: Readonly<Partial<Record<string, Direction>>> = {
    'left-up': [0, -1],
    'left-down': [0, 1],
    'left-left': [-1, 0],
    'left-right': [1, 0],
};

interface PointerPress {
    id: number;
    startX: number;
    startY: number;
    /** The session's offset when this pointer's drag began (non-zero inside grab mode). */
    baseDx: number;
    baseDy: number;
    /** Past the threshold: a drag, not a click. */
    dragging: boolean;
    /** Escape ended its drag: the rest of this press is ignored. */
    cancelled: boolean;
}

/**
 * An accessible move or resize handle for a game panel (a chat log, a
 * minimap): `[libGameDragHandle]` on a `<button libGameBtn>`, so the button
 * supplies the game focus ring, Enter and Space.
 *
 * **It reports movement and owns no geometry.** `dragStart` fires when a
 * drag begins, `dragMove` with `{dx, dy}` added up since then, and
 * `dragEnd` with `{committed}`. The consumer remembers its panel's geometry
 * on `dragStart`, applies start + delta (clamped to its own bounds) on each
 * `dragMove`, and on `dragEnd` keeps it (`committed: true`, and saves it if
 * it saves layouts) or restores the start (`committed: false`). `mode`
 * only picks the default name and class: in `resize` mode, read the delta
 * as a change of width and height.
 *
 * Input, all three ways:
 * - **Pointer** (mouse, pen, touch): a press captures the pointer, and
 *   becomes a drag only once it has travelled `LIB_GAME_DRAG_THRESHOLD_PX`,
 *   so a press that does not move stays a click. Releasing commits; a
 *   `pointercancel` (or lost capture) cancels. The handle has
 *   `touch-action: none`, and text selection is blocked while pressed.
 * - **Keyboard**: the arrow keys on the focused handle move or resize by
 *   `step` CSS px, `largeStep` with Shift. Outside grab mode each press is
 *   a whole drag (start, move, committed end). Escape during any drag
 *   cancels it.
 * - **Grab mode**, for a controller: a click (Enter, Space, a pad's A
 *   through the app's focus handling, or a pointer click) toggles
 *   `grabbed`, shown as `aria-pressed`. While grabbed, the d-pad and the
 *   left stick nudge the panel by `step`, repeating while held
 *   (`LIB_GAMEPAD_CONFIG`'s repeat curve), through
 *   `LibGamepadService.interceptPresses`, so the game does not act on them
 *   too. A or Enter (or Space, or a click) drops it, committed; B or Escape
 *   cancels it. Arrow keys and a pointer drag also work while grabbed, and
 *   a pointer release drops. Focus leaving the handle cancels a grab.
 *
 * The keys the handle uses (arrows always; Enter, Space and Escape while
 * grabbed or dragging) are its own, like a native slider's: their keydown
 * does not propagate, so a document-level key map (`LibGamepadService`) does
 * not walk a menu while the panel moves.
 *
 * **Accessibility.** The name defaults to `a11y.move_panel` or
 * `a11y.resize_panel` (`LIB_DEFAULT_STRINGS`, in the app's language);
 * `aria-label` on the handle overrides it. `aria-keyshortcuts` lists the
 * arrow keys and `aria-pressed` carries the grabbed state. `disabled` sets
 * `aria-disabled` (the button stays focusable and readable) and ignores
 * every input; disabling mid-drag cancels the drag.
 *
 * @example
 * ```html
 * <section class="chat" [style.left.px]="x()" [style.top.px]="y()">
 *   <button libGameBtn variant="ghost" libGameDragHandle
 *           (dragStart)="start = { x: x(), y: y() }"
 *           (dragMove)="moveTo(start.x + $event.dx, start.y + $event.dy)"
 *           (dragEnd)="$event.committed ? save() : moveTo(start.x, start.y)">
 *     <lib-icon name="drag_indicator" />
 *   </button>
 *   ...
 *   <button libGameBtn variant="ghost" libGameDragHandle mode="resize"
 *           aria-label="Resize chat" (dragMove)="..." (dragEnd)="..."></button>
 * </section>
 * ```
 */
@Directive({
    selector: 'button[libGameDragHandle]',
    standalone: true,
    exportAs: 'libGameDragHandle',
    host: {
        class: 'lib-game-drag-handle',
        '[class.lib-game-drag-handle--move]': "mode() === 'move'",
        '[class.lib-game-drag-handle--resize]': "mode() === 'resize'",
        '[class.lib-game-drag-handle--dragging]': 'dragging()',
        '[class.lib-game-drag-handle--grabbed]': 'grabbed()',
        '[style.touch-action]': "'none'",
        '[style.user-select]': "'none'",
        '[attr.aria-label]': 'ariaLabel() || defaultName()',
        '[attr.aria-pressed]': 'grabbed()',
        '[attr.aria-keyshortcuts]': 'shortcuts',
        '[attr.aria-disabled]': 'disabled() ? "true" : null',
        '(pointerdown)': 'onPointerDown($event)',
        '(pointermove)': 'onPointerMove($event)',
        '(pointerup)': 'onPointerUp($event)',
        '(pointercancel)': 'onPointerCancel($event)',
        '(lostpointercapture)': 'onPointerCancel($event)',
        '(click)': 'onClick()',
        '(keydown)': 'onKeyDown($event)',
        '(focusout)': 'onFocusOut($event)',
    },
})
export class LibGameDragHandleDirective {
    /** Move the panel, or resize it. Picks the default name and class. */
    readonly mode = input<LibGameDragMode>('move');
    /** CSS px per arrow press or pad nudge. */
    readonly step = input(8);
    /** CSS px per arrow press with Shift held. */
    readonly largeStep = input(32);
    /** Ignore every input (`aria-disabled`); disabling mid-drag cancels the drag. */
    readonly disabled = input(false, { transform: booleanAttribute });
    /** The consumer's name for the handle, over the default. */
    readonly ariaLabel = input<string | null>(null, { alias: 'aria-label' });

    /** A drag began (a pointer past the threshold, an arrow press, or a grab). */
    readonly dragStart = output<void>();
    /** Movement since the drag began. */
    readonly dragMove = output<LibGameDragDelta>();
    /** The drag ended: keep the result (`committed`), or restore the start. */
    readonly dragEnd = output<LibGameDragEnd>();

    private readonly grabbedState = signal(false);
    private readonly draggingState = signal(false);
    /** In grab mode (`aria-pressed`): pad and arrows nudge, A/Enter drops, B/Escape cancels. */
    readonly grabbed = this.grabbedState.asReadonly();
    /** A drag is in progress, by any input. */
    readonly dragging = this.draggingState.asReadonly();

    protected readonly shortcuts = ARROW_SHORTCUTS;
    private readonly libText = injectLibText();
    private readonly nameVersion = signal(0);

    private readonly host: HTMLButtonElement = inject<ElementRef<HTMLButtonElement>>(ElementRef).nativeElement;
    private readonly document = inject(DOCUMENT);
    private readonly gamepad = inject(LibGamepadService);
    private readonly gamepadConfig = inject(LIB_GAMEPAD_CONFIG);

    private offset: LibGameDragDelta = { dx: 0, dy: 0 };
    private pointer: PointerPress | null = null;
    /** A pointer drag just ended: the click that follows its release is not a toggle. */
    private suppressClick = false;
    private releaseIntercept: (() => void) | null = null;
    private repeat: ReturnType<typeof setTimeout> | null = null;
    private readonly blockSelection = (event: Event) => event.preventDefault();

    constructor() {
        this.libText.onChange(() => this.nameVersion.update(v => v + 1));
        effect(() => {
            if (this.disabled()) untracked(() => this.cancelAll());
        });
        inject(DestroyRef).onDestroy(() => {
            this.stopRepeat();
            this.releaseIntercept?.();
            this.releaseIntercept = null;
            this.stopSelectionBlock();
        });
    }

    protected defaultName(): string {
        this.nameVersion();
        return this.libText.text(this.mode() === 'resize' ? 'a11y.resize_panel' : 'a11y.move_panel');
    }

    // ---------------------------------------------------------------- pointer

    protected onPointerDown(event: PointerEvent): void {
        if (this.disabled() || this.pointer || event.button !== 0 || event.isPrimary === false) return;
        this.suppressClick = false;
        this.pointer = {
            id: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            baseDx: 0,
            baseDy: 0,
            dragging: false,
            cancelled: false,
        };
        capture(this.host, event.pointerId, true);
        this.document.addEventListener('selectstart', this.blockSelection);
    }

    protected onPointerMove(event: PointerEvent): void {
        const press = this.pointer;
        if (!press || press.cancelled || event.pointerId !== press.id) return;
        const dx = event.clientX - press.startX;
        const dy = event.clientY - press.startY;
        if (!press.dragging) {
            if (Math.hypot(dx, dy) < LIB_GAME_DRAG_THRESHOLD_PX) return;
            press.dragging = true;
            this.begin();
            press.baseDx = this.offset.dx;
            press.baseDy = this.offset.dy;
        }
        this.moveTo(press.baseDx + dx, press.baseDy + dy);
    }

    protected onPointerUp(event: PointerEvent): void {
        const press = this.pointer;
        if (!press || event.pointerId !== press.id) return;
        this.endPointer();
        if (!press.dragging) return;
        // Dragged (or dragged then cancelled): the click that follows is not a toggle.
        this.suppressClick = true;
        setTimeout(() => (this.suppressClick = false));
        if (!press.cancelled) this.finish(true);
    }

    protected onPointerCancel(event: PointerEvent): void {
        const press = this.pointer;
        if (!press || event.pointerId !== press.id) return;
        this.endPointer();
        if (press.dragging && !press.cancelled) this.finish(false);
    }

    /** Forget the press. The browser releases capture itself after `pointerup` or `pointercancel`; `release` is for anything else. */
    private endPointer(release = false): void {
        const press = this.pointer;
        this.pointer = null;
        this.stopSelectionBlock();
        if (press && release) capture(this.host, press.id, false);
    }

    private stopSelectionBlock(): void {
        this.document.removeEventListener('selectstart', this.blockSelection);
    }

    // ---------------------------------------------------------------- click: grab mode

    protected onClick(): void {
        if (this.suppressClick) {
            this.suppressClick = false;
            return;
        }
        if (this.disabled()) return;
        if (this.grabbedState()) this.finish(true);
        else this.grab();
    }

    private grab(): void {
        this.begin();
        this.grabbedState.set(true);
        // Safari does not focus a clicked button; the arrows need it focused.
        if (this.document.activeElement !== this.host) this.host.focus({ preventScroll: true });
        // No grace: the press that grabbed is still held, so it is no press;
        // a quick nudge right after must not be swallowed.
        this.releaseIntercept = this.gamepad.interceptPresses(input => this.onPadPress(input), { graceMs: 0 });
    }

    /** A fresh pad press while grabbed. True claims it from the game. */
    private onPadPress(input: LibGamepadInput): boolean {
        if (input.kind === 'key') return false; // the focused handle's keydown answers keys
        if (input.kind === 'button') {
            if (input.button === LibGamepadButton.A) {
                this.finish(true);
                return true;
            }
            if (input.button === LibGamepadButton.B) {
                this.finish(false);
                return true;
            }
        }
        const direction = input.kind === 'button' ? PAD_DIRECTIONS[input.button] : STICK_DIRECTIONS[input.stick];
        if (!direction) return false;
        this.nudge(direction, this.step());
        this.startRepeat(input, direction);
        return true;
    }

    /** Nudge again while `input` stays held: after the repeat delay, then every interval. */
    private startRepeat(input: LibGamepadInput, direction: Direction): void {
        this.stopRepeat();
        const { repeatDelayMs, repeatIntervalMs } = this.gamepadConfig;
        const tick = (delay: number) => {
            this.repeat = setTimeout(() => {
                this.repeat = null;
                if (!this.grabbedState() || !this.isHeld(input)) return;
                this.nudge(direction, this.step());
                tick(repeatIntervalMs);
            }, delay);
        };
        tick(repeatDelayMs);
    }

    private isHeld(input: LibGamepadInput): boolean {
        const held = this.gamepad.heldInputs();
        if (input.kind === 'button') return held.buttons.has(input.button);
        if (input.kind === 'stick') return held.sticks.has(input.stick);
        return held.keys.has(input.key);
    }

    private stopRepeat(): void {
        if (this.repeat !== null) clearTimeout(this.repeat);
        this.repeat = null;
    }

    // ---------------------------------------------------------------- keyboard

    protected onKeyDown(event: KeyboardEvent): void {
        if (this.disabled()) return;
        const key = event.key;
        if (key === 'Escape') {
            if (!this.draggingState()) return;
            event.preventDefault();
            event.stopPropagation();
            this.cancelAll();
            return;
        }
        if (key === 'Enter' || key === ' ') {
            // A held Enter repeats the native click: one toggle per press.
            if (event.repeat) event.preventDefault();
            // The native click drops; the game must not also confirm.
            if (this.grabbedState() || event.repeat) event.stopPropagation();
            return;
        }
        const direction = KEY_DIRECTIONS[key];
        if (!direction || event.ctrlKey || event.altKey || event.metaKey) return;
        event.preventDefault();
        event.stopPropagation();
        if (this.pointer?.dragging) return;
        const amount = event.shiftKey ? this.largeStep() : this.step();
        if (this.grabbedState()) {
            this.nudge(direction, amount);
            return;
        }
        this.begin();
        this.nudge(direction, amount);
        this.finish(true);
    }

    protected onFocusOut(event: FocusEvent): void {
        if (!this.grabbedState() || this.pointer) return;
        // A window switch blurs the handle too (to nowhere, the page losing
        // focus); that is not leaving it.
        if (event.relatedTarget === null && !this.document.hasFocus()) return;
        this.finish(false);
    }

    // ---------------------------------------------------------------- the session

    private begin(): void {
        if (this.draggingState()) return;
        this.offset = { dx: 0, dy: 0 };
        this.draggingState.set(true);
        this.dragStart.emit();
    }

    private nudge([x, y]: Direction, amount: number): void {
        this.moveTo(this.offset.dx + x * amount, this.offset.dy + y * amount);
    }

    private moveTo(dx: number, dy: number): void {
        this.offset = { dx, dy };
        this.dragMove.emit({ dx, dy });
    }

    /** End the drag and grab mode, if any, emitting `dragEnd`. */
    private finish(committed: boolean): void {
        this.stopRepeat();
        this.releaseIntercept?.();
        this.releaseIntercept = null;
        this.grabbedState.set(false);
        if (!this.draggingState()) return;
        this.draggingState.set(false);
        this.offset = { dx: 0, dy: 0 };
        this.dragEnd.emit({ committed });
    }

    /** Escape, or `disabled`: cancel whatever is in progress; a pointer still pressed is ignored until released. */
    private cancelAll(): void {
        if (this.pointer) {
            this.pointer.cancelled = true;
            if (this.disabled()) this.endPointer(true);
        }
        this.finish(false);
    }
}

/**
 * Set or release pointer capture. Both throw `NotFoundError` for a pointer
 * that is no longer active (a synthetic event's, or a touch already lifted);
 * the drag still works uncaptured while the pointer stays over the handle.
 */
function capture(element: Element, pointerId: number, on: boolean): void {
    try {
        if (on) element.setPointerCapture(pointerId);
        else element.releasePointerCapture(pointerId);
    } catch {
        /* not an active pointer */
    }
}
