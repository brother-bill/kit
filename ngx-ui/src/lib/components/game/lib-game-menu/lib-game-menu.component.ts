import type { AfterViewInit } from '@angular/core';
import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ElementRef,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    effect,
    inject,
    input,
    model,
    output,
    viewChild,
    viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Listbox, Option } from '@angular/aria/listbox';
import { LibGamepadService } from '../../../services/gamepad/lib-gamepad.service';
import { LibGamepadInputDevice } from '../../../services/gamepad/lib-gamepad.types';
import { LibSoundFxService } from '../../../services/sound-fx/lib-sound-fx.service';
import { LibGameMenuItemDirective } from './lib-game-menu-item.directive';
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
 * Input flows through `LibGamepadService` as named actions. Default mappings:
 *
 *   libGameMenuUp      w/a, ArrowLeft (capture)  d-pad up/left    (12, 14)
 *   libGameMenuDown    s/d, ArrowRight (capture) d-pad down/right (13, 15)
 *   (ArrowUp/Down, Home/End, typeahead: handled by ngListbox itself)
 *   libGameMenuBack    Escape               B                (1)
 *   libGameMenuConfirm (none)               A                (0)
 *
 * Left/right alias up/down so a vertical menu is fully navigable from
 * either d-pad axis — controllers and one-handed keyboard users shouldn't
 * have to know which axis a menu happens to be laid out on.
 *
 * Enter / Space confirm comes from the focused button's native click — the
 * service doesn't register them to avoid double-firing.
 *
 * Consumers can override any mapping by calling
 * `gamepad.registerAction('libGameMenu…', { keyboard: […], gamepad: { … } })`
 * with the same action name; the menu reacts to action names, not specific
 * keys or button indices.
 *
 * Sounds are routed through `LibSoundFxService` — provide one via
 * `provideLibSoundFx(...)` to make selection audible.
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
    imports: [Listbox, Option, LibGameMenuItemDirective],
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
                    [disabled]="option.disabled ?? false"
                    (focus)="setActive(i, true)"
                    (mouseenter)="setActive(i, true)"
                    (click)="confirm(i)">
                    <span class="lib-game-menu-item-cursor" aria-hidden="true"></span>
                    <span class="lib-game-menu-item-label">{{ option.label }}</span>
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

    readonly selected = output<LibGameMenuSelectEvent<T>>();
    readonly back = output<void>();

    /**
     * Currently active (cursor-marked) item index. Use `[(activeIndex)]` for
     * two-way binding when the parent owns selection state (e.g. when a
     * controller resets to 0 on submenu push). Defaults to 0 — no binding
     * needed if the menu manages its own selection.
     */
    readonly activeIndex = model(0);
    readonly activeOption = computed<LibGameMenuOption<T> | undefined>(
        () => this.options()[this.activeIndex()],
    );
    readonly activeDescription = computed<string>(() => this.activeOption()?.description ?? '');

    readonly panelId = `lib-game-menu-${nextId++}`;

    private readonly itemDirectives = viewChildren(LibGameMenuItemDirective);
    private readonly listboxRef = viewChild(Listbox);

    private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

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
            if (!this.keyboardEnabled()) return;
            if (event.metaKey || event.ctrlKey || event.altKey) return;
            const key = event.key.toLowerCase();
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
            queueMicrotask(() => {
                // gotoFirst() drives the LISTBOX PATTERN (roving tabindex +
                // focus together); bare element.focus() would move DOM focus
                // while the pattern's active item — and the Tab stop — stayed
                // behind (the pattern ignores programmatic focusin).
                const listbox = this.listboxRef();
                if (listbox && this.activeIndex() === 0) listbox.gotoFirst();
                else this.focus();
            });
        });

        this.gamepad
            .buttonEvents()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(event => {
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

    ngAfterViewInit(): void {
        if (this.autoFocus()) queueMicrotask(() => this.focus());
    }

    /** Place focus on the active item. */
    focus(): void {
        this.itemDirectives()[this.activeIndex()]?.focus();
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
        const option = this.options()[index];
        if (option.disabled) return;
        if (this.soundsEnabled()) {
            this.sound.play(LIB_GAME_MENU_SOUNDS.confirm, { volume: 0.33 });
        }
        this.selected.emit({ index, option });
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
        // handler in the constructor. These actions are gamepad-only.
        this.gamepad.registerAction(LIB_GAME_MENU_ACTIONS.UP, {
            keyboard: [],
            gamepad: { buttons: [12, 14] },
        });
        this.gamepad.registerAction(LIB_GAME_MENU_ACTIONS.DOWN, {
            keyboard: [],
            gamepad: { buttons: [13, 15] },
        });
        this.gamepad.registerAction(LIB_GAME_MENU_ACTIONS.BACK, {
            keyboard: ['Escape'],
            gamepad: { buttons: [1] },
        });
        this.gamepad.registerAction(LIB_GAME_MENU_ACTIONS.CONFIRM, {
            keyboard: [],
            gamepad: { buttons: [0] },
        });
    }
}
