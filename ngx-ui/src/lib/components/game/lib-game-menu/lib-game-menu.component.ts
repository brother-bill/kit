import type { AfterViewInit } from '@angular/core';
import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ElementRef,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    contentChild,
    effect,
    inject,
    input,
    model,
    output,
    untracked,
    viewChild,
    viewChildren,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Listbox, Option } from '@angular/aria/listbox';
import { LibGamepadService } from '../../../services/gamepad/lib-gamepad.service';
import {
    LibGamepadButton,
    LibGamepadInputDevice,
} from '../../../services/gamepad/lib-gamepad.types';
import { LibSoundFxService } from '../../../services/sound-fx/lib-sound-fx.service';
import { isActivationKey } from '../../../a11y/lib-key-activation';
import { LibGameMenuItemDirective } from './lib-game-menu-item.directive';
import { LibGameMenuRowDirective } from './lib-game-menu-row.directive';
import type {
    LibGameMenuOption,
    LibGameMenuSelectEvent,
} from './lib-game-menu.types';
import {
    LIB_GAME_MENU_ACTIONS,
    LIB_GAME_MENU_SOUNDS,
} from './lib-game-menu.types';

let nextId = 0;

/**
 * Inline always-visible game-style menu with a selection cursor on the active
 * item, built on @angular/aria's Listbox (roving tabindex, arrow/Home/End/
 * typeahead nav, listbox+option semantics) with unified gamepad input on top.
 *
 * Visual styling (retro/pixel-art, material-flat, custom) is driven entirely
 * by CSS custom properties (see `--lib-game-menu-*`). The component itself is
 * style-agnostic so the same menu can wear different looks per app/theme.
 *
 * Input flows through `LibGamepadService` as named actions. Default mappings
 * (pad buttons by their `LibGamepadButton` name):
 *
 *   action             keyboard                  pad
 *   libGameMenuUp      w/a, ArrowLeft (capture)  DPAD_UP, DPAD_LEFT, left stick up
 *   libGameMenuDown    s/d, ArrowRight (capture) DPAD_DOWN, DPAD_RIGHT, left stick down
 *   (ArrowUp/Down, Home/End, typeahead: handled by ngListbox itself)
 *   libGameMenuBack    Escape                    B
 *   libGameMenuConfirm (none)                    A
 *
 * The left stick walks the menu like the d-pad (stick-as-d-pad: pushed past
 * `stickPress`, it presses once and auto-repeats while held).
 *
 * Confirm grace: the menu arms `libGameMenuConfirm` and `libGameMenuBack`
 * (`LibGamepadService.armConfirmGrace`) when it mounts and whenever its
 * `options` are swapped, so the A that opened the menu, or picked the row
 * whose answer brought in the new options, does nothing here until it is
 * let go and pressed again; nor does an Escape or B still held from the
 * screen before. With `confirmGraceMs` set (`provideLibGamepad`), a fresh
 * press in that window is held off too. Before its first check with its
 * inputs bound, the menu ignores every pad and key event: the press whose
 * subscriber opened it (a dialog, mid-dispatch) is not a press in it.
 *
 * Left/right alias up/down so a vertical menu is fully navigable from
 * either d-pad axis — controllers and one-handed keyboard users shouldn't
 * have to know which axis a menu happens to be laid out on. A host whose
 * left/right MEAN something else (a page turn) sets `[crossAxisNav]="false"`
 * and the keys pass through untouched.
 *
 * Enter / Space confirm comes from the focused button's native click — the
 * service doesn't register them to avoid double-firing. Enter clicks on
 * keydown, Space on keyup, neither on auto-repeat (`LibKeyActivation`); a
 * Space outside a typeahead search is kept from the listbox, whose typeahead
 * would cancel it (see `leaveSpaceToButton`).
 *
 * Consumers can override any mapping by calling
 * `gamepad.registerAction('libGameMenu…', { keyboard: […], gamepad: { … } })`
 * with the same action name; the menu reacts to action names, not specific
 * keys or button indices.
 *
 * Sounds are routed through `LibSoundFxService` — provide one via
 * `provideLibSoundFx(...)` to make selection audible.
 *
 * A row that says more than its label (a name and a count, a glyph) takes an
 * `<ng-template libGameMenuRow>` (see `LibGameMenuRowDirective`). An option
 * can carry its own `ariaLabel`, and be `refused` rather than `disabled`
 * when the host must still hear the press to say why (see
 * `LibGameMenuOption`).
 *
 * A radio-style list (an order, a setting: one standing choice among the
 * rows) binds `[(chosenIndex)]`, which marks that row `aria-selected`; the
 * cursor is still `activeIndex`. A row is chosen by activating it, and with
 * `followCursor` also by moving the cursor onto it from the keyboard or the
 * pad (the radio group's own read), never by a pointer hovering over it.
 *
 * A host that shows more about the cursor's row elsewhere (an item box or
 * info line under the list) gives that element an id and passes it as
 * `activeDescribedBy`: the active row, and only it, is then
 * `aria-describedby` that element, so its words are read out with the row.
 *
 * @example
 * ```html
 * <lib-game-menu
 *   [options]="menuOptions()"
 *   (selected)="onSelect($event)"
 *   (back)="onBack()"
 *   (activeIndexChange)="active.set($event)"
 * />
 * ```
 */
@Component({
    selector: 'lib-game-menu',
    standalone: true,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Listbox, Option, LibGameMenuItemDirective, NgTemplateOutlet],
    template: `
        <!-- @angular/aria Listbox: roving tabindex (ONE Tab stop), arrow
             nav + Home/End + typeahead handled by the library. "readonly"
             disables the pattern's own selection — activation stays on the
             native button click (Enter/Space on the focused item), which
             invoke-style game menus want (select = act, immediately). -->
        <div
            ngListbox
            class="lib-game-menu-panel"
            focusMode="roving"
            selectionMode="explicit"
            readonly
            [values]="chosenValues()"
            [attr.aria-label]="ariaLabel()"
            [attr.id]="panelId">
            @for (option of options(); track $index; let i = $index) {
                <button
                    ngOption
                    libGameMenuItem
                    type="button"
                    class="lib-game-menu-item"
                    [value]="i"
                    [label]="option.label"
                    [class.active]="i === activeIndex()"
                    [disabled]="!!(option.disabled || option.refused)"
                    [attr.aria-label]="option.ariaLabel ?? null"
                    [attr.aria-describedby]="i === activeIndex() ? activeDescribedBy() || null : null"
                    (focus)="onItemFocus(i)"
                    (mouseenter)="setActive(i, true)"
                    (click)="confirm(i)">
                    <span class="lib-game-menu-item-cursor" aria-hidden="true"></span>
                    @if (rowTemplate(); as row) {
                        <span class="lib-game-menu-item-content">
                            <ng-container
                                [ngTemplateOutlet]="row.template"
                                [ngTemplateOutletContext]="{
                                    $implicit: option,
                                    index: i,
                                    active: i === activeIndex()
                                }" />
                        </span>
                    } @else {
                        <span class="lib-game-menu-item-label">{{ option.label }}</span>
                    }
                </button>
            }
        </div>
    `,
    host: { class: 'lib-game-menu' },
})
export class LibGameMenuComponent<T = unknown> implements AfterViewInit {
    private readonly destroyRef = inject(DestroyRef);
    private readonly gamepad = inject(LibGamepadService);
    private readonly sound = inject(LibSoundFxService);

    readonly options = input.required<LibGameMenuOption<T>[]>();
    readonly ariaLabel = input<string>('Menu');
    readonly soundsEnabled = input(true, { transform: booleanAttribute });
    readonly gamepadEnabled = input(true, { transform: booleanAttribute });
    readonly keyboardEnabled = input(true, { transform: booleanAttribute });
    readonly autoFocus = input(true, { transform: booleanAttribute });
    /** Do ArrowLeft/Right and A/D step the cursor too? (See the class doc.) */
    readonly crossAxisNav = input(true, { transform: booleanAttribute });
    /**
     * Id (or space-separated ids) of the element describing the active row,
     * set as that row's `aria-describedby`; null or empty for none. The
     * element is the host's, and must be in the DOM while its id is passed.
     */
    readonly activeDescribedBy = input<string | null>(null);

    readonly selected = output<LibGameMenuSelectEvent<T>>();
    readonly back = output<void>();

    /**
     * Currently active (cursor-marked) item index. Use `[(activeIndex)]` for
     * two-way binding when the parent owns selection state (e.g. when a
     * controller resets to 0 on submenu push). Defaults to 0 — no binding
     * needed if the menu manages its own selection.
     */
    readonly activeIndex = model(0);
    /**
     * The standing choice of a radio-style list, or null for an invoke menu
     * (see the class doc). A list keeps a choice once it has one, or from the
     * start with `followCursor`, so start a radio list on its current row.
     */
    readonly chosenIndex = model<number | null>(null);
    /** Does a keyboard or pad cursor move choose the row it lands on? */
    readonly followCursor = input(false, { transform: booleanAttribute });
    protected readonly chosenValues = computed(() => {
        const chosen = this.chosenIndex();
        return chosen === null ? [] : [chosen];
    });
    readonly activeOption = computed<LibGameMenuOption<T> | undefined>(
        () => this.options()[this.activeIndex()],
    );
    readonly activeDescription = computed<string>(() => this.activeOption()?.description ?? '');

    readonly panelId = `lib-game-menu-${nextId++}`;

    private readonly itemDirectives = viewChildren(LibGameMenuItemDirective);
    private readonly listboxRef = viewChild(Listbox);
    protected readonly rowTemplate = contentChild(LibGameMenuRowDirective);

    private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

    /**
     * Has the menu been checked with its inputs bound? A menu is constructed
     * (subscribed, confirm registered) before its inputs are set, and a
     * press can reach it in between: a subscriber of an earlier action on
     * that same press that opens a dialog holding this menu, or a parent
     * whose first check threw. Until then it ignores every button event.
     */
    private bound = false;

    constructor() {
        this.registerDefaultActions();

        // Game nav aliases: WASD + ArrowLeft/Right mirror ArrowUp/Down (a
        // vertical menu is navigable from either axis / one-handed). The
        // ngListbox owns ArrowUp/Down itself, ignores Left/Right when
        // vertical, and would treat w/a/s/d as TYPEAHEAD characters — so
        // these four pairs are handled here in the CAPTURE phase, before
        // the listbox pattern sees them. Every other printable key still
        // reaches the listbox's typeahead untouched.
        const aliasNav = (event: KeyboardEvent) => {
            if (this.leaveSpaceToButton(event)) return;
            if (!this.keyboardEnabled()) return;
            if (event.metaKey || event.ctrlKey || event.altKey) return;
            const key = event.key.toLowerCase();
            if (
                !this.crossAxisNav() &&
                (key === 'a' || key === 'd' || key === 'arrowleft' || key === 'arrowright')
            ) return;
            const delta =
                key === 'w' || key === 'a' || key === 'arrowleft'
                    ? -1
                    : key === 's' || key === 'd' || key === 'arrowright'
                      ? 1
                      : 0;
            if (delta === 0) return;
            event.preventDefault();
            event.stopPropagation();
            this.navigate(delta);
        };
        const host = this.elementRef.nativeElement;
        host.addEventListener('keydown', aliasNav, true);
        this.destroyRef.onDestroy(() =>
            host.removeEventListener('keydown', aliasNav, true),
        );

        // Focus follows the cursor. Keyboard confirm rides the NATIVE
        // button activation (Enter/Space on the focused item — see
        // registerDefaultActions), so DOM focus must track activeIndex
        // through OPTION SWAPS too: replacing the options in-place (quiz
        // question -> next question) used to leave focus on a removed
        // node — the cursor showed item 0 but Enter hit nothing until an
        // arrow key re-synced. Microtask: viewChildren settle post-render.
        effect(() => {
            this.options();
            this.activeIndex();
            if (!this.autoFocus() || !this.keyboardEnabled()) return;
            // focus() drives the LISTBOX PATTERN (roving tabindex + focus
            // together), not just the element: see its comment.
            queueMicrotask(() => this.focus());
        });

        // Confirm grace, on mount (this effect's first run) and on every
        // options swap: an A or Escape held from the screen before, or the
        // A that picked the row whose answer swapped these options in, is
        // still down, and its auto-repeat would pick here. Keyboard
        // Enter/Space confirm is the native click (see
        // registerDefaultActions), so it is untouched. The first run is
        // also where the menu starts hearing the pad (see `bound`): a
        // component's effects run once its inputs are set, so the press
        // that opened a menu never picks in it, even mid-dispatch.
        effect(() => {
            this.options();
            this.bound = true;
            untracked(() =>
                this.gamepad.armConfirmGrace([
                    LIB_GAME_MENU_ACTIONS.CONFIRM,
                    LIB_GAME_MENU_ACTIONS.BACK,
                ]),
            );
        });

        this.gamepad
            .buttonEvents()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(event => {
                if (!this.bound) return;
                if (event.type !== 'down') return;
                if (
                    event.device === LibGamepadInputDevice.GAMEPAD &&
                    !this.gamepadEnabled()
                ) return;
                if (
                    event.device === LibGamepadInputDevice.KEYBOARD &&
                    !this.keyboardEnabled()
                ) return;

                switch (event.action) {
                    case LIB_GAME_MENU_ACTIONS.UP:
                        this.navigate(-1);
                        break;
                    case LIB_GAME_MENU_ACTIONS.DOWN:
                        this.navigate(1);
                        break;
                    case LIB_GAME_MENU_ACTIONS.CONFIRM:
                        this.confirm(this.activeIndex());
                        break;
                    case LIB_GAME_MENU_ACTIONS.BACK:
                        this.emitBack();
                        break;
                }
            });
    }

    /**
     * A Space on a focused row is that row's press, and the row is a native
     * button, which clicks on the Space's keyup (`LibKeyActivation` has the
     * rule) unless something cancels the keydown. The listbox's typeahead
     * cancels every printable key it is handed, Space included, even while
     * no search is running (when its own search ignores a Space), so the
     * menu answered Enter and never Space (owner, 2026-11-06). Here, in the
     * capture phase, a Space that is not part of a search is kept from the
     * listbox: its propagation stops, which the listbox's handler did to it
     * anyway, and its default is left alone, so the browser presses the row.
     * A Space typed mid-search ("Max E") still reaches the typeahead.
     */
    private leaveSpaceToButton(event: KeyboardEvent): boolean {
        if (event.key !== ' ' || !isActivationKey(event)) return false;
        if (!(event.target instanceof HTMLElement) || !event.target.matches('.lib-game-menu-item')) return false;
        if (this.listboxRef()?._pattern.listBehavior.isTyping()) return false;
        event.stopPropagation();
        return true;
    }

    ngAfterViewInit(): void {
        if (this.autoFocus()) queueMicrotask(() => this.focus());
    }

    /**
     * Place focus on the active item, and make it the listbox PATTERN's
     * active item too. The pattern ignores programmatic focus, so a bare
     * `element.focus()` on a row other than the first (a cursor restored on
     * the way back from a submenu, a row the pointer moved to) left its
     * roving tabindex and its next arrow step on the old row.
     */
    focus(): void {
        const index = this.activeIndex();
        const listbox = this.listboxRef();
        const item = listbox?._pattern.inputs.items()[index];
        if (listbox && item) {
            listbox._pattern.listBehavior.goto(item);
            return;
        }
        this.itemDirectives()[index]?.focus();
    }

    /**
     * A row took focus. A hover has already made it the cursor (and the
     * focus that follows changes nothing), so a row that was NOT the cursor
     * got here by a key, a pad step or the typeahead: the moves a
     * `followCursor` list chooses on.
     */
    protected onItemFocus(index: number): void {
        if (index === this.activeIndex()) return;
        this.setActive(index, true);
        if (this.followCursor()) this.choose(index);
    }

    setActive(index: number, playSound: boolean): void {
        if (index === this.activeIndex()) return;
        // model().set() emits to any [(activeIndex)] binding on the parent.
        this.activeIndex.set(index);
        if (playSound && this.soundsEnabled()) {
            this.sound.play(LIB_GAME_MENU_SOUNDS.navigate, { volume: 0.33 });
        }
    }

    confirm(index: number): void {
        // An index past the end (A on an emptied menu) is no row at all.
        const options = this.options();
        if (index < 0 || index >= options.length) return;
        const option = options[index];
        if (option.disabled) return;
        if (!option.refused) this.choose(index);
        // A refused row is the host's to answer (with its reason, and its
        // own sound); the menu only passes the press on.
        if (this.soundsEnabled() && !option.refused) {
            this.sound.play(LIB_GAME_MENU_SOUNDS.confirm, { volume: 0.33 });
        }
        this.selected.emit({ index, option });
    }

    /** Make a row the standing choice, when this list keeps one. */
    private choose(index: number): void {
        const options = this.options();
        if (index < 0 || index >= options.length) return;
        const option = options[index];
        if (option.disabled || option.refused) return;
        if (this.chosenIndex() === null && !this.followCursor()) return;
        this.chosenIndex.set(index);
    }

    private emitBack(): void {
        if (this.soundsEnabled()) {
            this.sound.play(LIB_GAME_MENU_SOUNDS.back, { volume: 0.33 });
        }
        this.back.emit();
    }

    /**
     * Drive the listbox PATTERN one step. Synthetic ArrowUp/ArrowDown into
     * its own keydown handler is the only way that keeps the pattern's
     * active item, roving tabindex, and DOM focus in one place — the
     * pattern ignores programmatic focus, so moving focus ourselves left
     * the Tab stop behind on the old item.
     */
    private navigate(delta: 1 | -1): void {
        this.listboxRef()?.element.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: delta > 0 ? 'ArrowDown' : 'ArrowUp',
                bubbles: true,
            }),
        );
    }

    private registerDefaultActions(): void {
        // Enter/Space confirm is handled by the native button click when a
        // menu item has focus — registering them here would double-fire.
        // Keyboard: ArrowUp/Down + Home/End + typeahead are the ngListbox's
        // job (registering arrows here too made every press step twice);
        // the WASD / ArrowLeft/Right game aliases live in the capture-phase
        // handler in the constructor. These actions are gamepad-only,
        // except Escape for back.
        this.gamepad.registerAction(LIB_GAME_MENU_ACTIONS.UP, {
            keyboard: [],
            gamepad: {
                buttons: [LibGamepadButton.DPAD_UP, LibGamepadButton.DPAD_LEFT],
                stick: ['left-up'],
            },
        });
        this.gamepad.registerAction(LIB_GAME_MENU_ACTIONS.DOWN, {
            keyboard: [],
            gamepad: {
                buttons: [LibGamepadButton.DPAD_DOWN, LibGamepadButton.DPAD_RIGHT],
                stick: ['left-down'],
            },
        });
        this.gamepad.registerAction(LIB_GAME_MENU_ACTIONS.BACK, {
            keyboard: ['Escape'],
            gamepad: { buttons: [LibGamepadButton.B] },
        });
        this.gamepad.registerAction(LIB_GAME_MENU_ACTIONS.CONFIRM, {
            keyboard: [],
            gamepad: { buttons: [LibGamepadButton.A] },
        });
    }
}
