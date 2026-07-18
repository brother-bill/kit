import type { AfterViewInit } from '@angular/core';
import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    effect,
    inject,
    input,
    model,
    output,
    viewChildren,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
 * item, native ARIA semantics, and unified keyboard + gamepad input.
 *
 * Visual styling (retro/pixel-art, material-flat, custom) is driven entirely
 * by CSS custom properties (see `--lib-game-menu-*`). The component itself is
 * style-agnostic so the same menu can wear different looks per app/theme.
 *
 * Input flows through `LibGamepadService` as named actions. Default mappings:
 *
 *   libGameMenuUp      ArrowUp/Left, w/a    d-pad up/left    (12, 14)
 *   libGameMenuDown    ArrowDown/Right, s/d d-pad down/right (13, 15)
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
    imports: [LibGameMenuItemDirective],
    template: `
        <div
            class="lib-game-menu-panel"
            role="menu"
            [attr.aria-label]="ariaLabel()"
            [attr.id]="panelId">
            @for (option of options(); track option.label; let i = $index) {
                <button
                    libGameMenuItem
                    type="button"
                    role="menuitem"
                    class="lib-game-menu-item"
                    [class.active]="i === activeIndex()"
                    [disabled]="option.disabled ?? false"
                    [attr.aria-disabled]="option.disabled ? 'true' : null"
                    (focus)="setActive(i, false)"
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

    constructor() {
        this.registerDefaultActions();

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
            queueMicrotask(() => this.focus());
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
                        this.moveActive(-1);
                        break;
                    case LIB_GAME_MENU_ACTIONS.DOWN:
                        this.moveActive(1);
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

    private moveActive(delta: number): void {
        const items = this.itemDirectives();
        const len = items.length;
        if (!len) return;

        // Walk forward in the chosen direction, skipping disabled items. If
        // every other item is disabled, the loop completes and we bail.
        let next = this.activeIndex();
        for (let i = 0; i < len; i++) {
            next = (next + delta + len) % len;
            if (!items[next].disabled) break;
        }
        if (next === this.activeIndex()) return;

        this.setActive(next, true);
        items[next].focus();
    }

    private registerDefaultActions(): void {
        // Enter/Space confirm is handled by the native button click when a
        // menu item has focus — registering them here would double-fire.
        this.gamepad.registerAction(LIB_GAME_MENU_ACTIONS.UP, {
            keyboard: ['ArrowUp', 'ArrowLeft', 'w', 'a'],
            gamepad: { buttons: [12, 14] },
        });
        this.gamepad.registerAction(LIB_GAME_MENU_ACTIONS.DOWN, {
            keyboard: ['ArrowDown', 'ArrowRight', 's', 'd'],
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
