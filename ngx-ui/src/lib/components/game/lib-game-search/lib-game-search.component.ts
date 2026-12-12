import {
    ChangeDetectionStrategy,
    Component,
    type ElementRef,
    ViewEncapsulation,
    booleanAttribute,
    input,
    model,
    output,
    viewChild,
} from '@angular/core';
import { hasModifierKey } from '@angular/cdk/keycodes';
import { LibGameButtonDirective } from '../lib-game-button/lib-game-button.directive';

let nextId = 0;

/**
 * A game search field: a labelled native `<input type="search">` and a
 * clear button (`libGameBtn`) after it. A bag's or a shop's "find by name".
 *
 * - **Typing** writes `value` (a model, `[(value)]`) on every input, so a
 *   list can narrow as the player types. The field keeps its own arrows
 *   and Home/End (the caret), as every text field does.
 * - **Escape** with something typed clears it and is consumed, so an
 *   enclosing dialog does not also close. With the field already empty it
 *   bubbles, and the dialog's Escape works as before.
 * - **The clear button** is drawn only while there is something to clear.
 *   It clears and puts focus back in the field: the button goes away under
 *   the press, and focus must not go with it. The browser's own cancel
 *   glyph is hidden (WebKit draws one no keyboard can reach); this one is a
 *   real button in the tab order, so a pad's focus walk reaches it too.
 * - **`fieldClick`** is a click on the field itself: a mouse, a tap, or a
 *   pad's A, which an app turns into a click on the focused element. An app
 *   with an on-screen keyboard opens it from here when the pad is in use,
 *   and sets `readonly` while those keys type for the player.
 * - **Names**: `label` is the field's visible `<label>`; `labelHidden` keeps
 *   it for a screen reader only (a toolbar that already says what it is).
 *   `clearLabel` names the clear button (English default). `describedBy`
 *   and `controls` are ids for `aria-describedby` / `aria-controls` (the
 *   list the field narrows).
 *
 * Focus is the game ring, drawn by the look (`game-search-component()`, the
 * same `--lib-game-ring-*` ring as `libGameBtn`); this component never
 * styles `:focus` itself. Sizes are in `em`, and every target is at least
 * 24 CSS px (WCAG 2.5.8), the game button's touch floor on a coarse pointer.
 * The field's fill and edge are `--lib-game-search-bg` and
 * `--lib-game-search-border-color`, falling back to the game button's.
 *
 * @example
 * ```html
 * <lib-game-search
 *   [(value)]="query"
 *   label="Search"
 *   placeholder="Item name"
 *   clearLabel="Clear search"
 *   controls="bag-grid"
 *   (fieldClick)="openPadKeys()" />
 * ```
 */
@Component({
    selector: 'lib-game-search',
    standalone: true,
    exportAs: 'libGameSearch',
    imports: [LibGameButtonDirective],
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <label class="lib-game-search__label" [class.lib-sr-only]="labelHidden()" [for]="fieldId">{{ label() }}</label>
        <span class="lib-game-search__box">
            <input
                #field
                class="lib-game-search__field"
                type="search"
                autocomplete="off"
                spellcheck="false"
                enterkeyhint="search"
                [id]="fieldId"
                [value]="value()"
                [readOnly]="readonly()"
                [attr.placeholder]="placeholder() || null"
                [attr.aria-describedby]="describedBy() || null"
                [attr.aria-controls]="controls() || null"
                (input)="onInput($event)"
                (keydown)="onKeydown($event)"
                (click)="fieldClick.emit()" />
            @if (value()) {
                <button
                    type="button"
                    libGameBtn
                    variant="secondary"
                    class="lib-game-search__clear"
                    [attr.aria-label]="clearLabel()"
                    [attr.aria-controls]="fieldId"
                    (click)="clear()">
                    <span aria-hidden="true">&times;</span>
                </button>
            }
        </span>
    `,
    styles: `
        .lib-game-search {
            display: inline-flex;
            align-items: center;
            gap: 0.5em;
            min-width: 0;
            color: inherit;
            font-family: inherit;
        }
        .lib-game-search__label {
            flex: 0 0 auto;
        }
        .lib-game-search__box {
            display: flex;
            align-items: center;
            gap: 0.25em;
            flex: 1 1 auto;
            min-width: 0;
        }
        .lib-game-search__field {
            flex: 1 1 auto;
            min-width: 0;
            box-sizing: border-box;
            min-height: max(1.75em, 24px);
            margin: 0;
            padding: 0.125em 0.375em;
            font: inherit;
            line-height: 1.2;
            color: inherit;
            background: var(--lib-game-search-bg, var(--lib-game-btn-bg, transparent));
            border: var(--lib-game-btn-border-width, 2px) solid
                var(--lib-game-search-border-color, var(--lib-game-btn-border-color, currentColor));
            border-radius: var(--lib-game-btn-radius, 0);
            appearance: none;
            cursor: text;
        }
        /* The browser's own clear glyph: no keyboard reaches it, and the
           clear button after the field does its job. */
        .lib-game-search__field::-webkit-search-cancel-button,
        .lib-game-search__field::-webkit-search-decoration {
            appearance: none;
        }
        .lib-game-search .lib-game-search__clear {
            flex: 0 0 auto;
            box-sizing: border-box;
            min-width: max(1.75em, 24px);
            min-height: max(1.75em, 24px);
            padding: 0.125em 0.375em;
            line-height: 1;
        }
        @media (pointer: coarse) {
            .lib-game-search .lib-game-search__clear {
                min-width: max(1.75em, var(--lib-game-btn-touch-target, 44px));
                min-height: max(1.75em, var(--lib-game-btn-touch-target, 44px));
            }
        }
        @media (forced-colors: active) {
            .lib-game-search__field {
                border-color: CanvasText;
            }
        }
    `,
    host: {
        class: 'lib-game-search',
    },
})
export class LibGameSearchComponent {
    /** What is typed. Two-way: `[(value)]`. */
    readonly value = model('');
    /** The field's label (visible unless `labelHidden`). */
    readonly label = input.required<string>();
    /** Keep the label for a screen reader only. */
    readonly labelHidden = input(false, { transform: booleanAttribute });
    /** The field's placeholder; none by default. */
    readonly placeholder = input('');
    /** The clear button's name. */
    readonly clearLabel = input('Clear search');
    /** The id(s) the field is described by. */
    readonly describedBy = input('');
    /** The id of what the field narrows (a list, a grid). */
    readonly controls = input('');
    /** The field takes no typing (an on-screen keyboard is typing for the player). */
    readonly readonly = input(false, { transform: booleanAttribute });

    /** A click on the field itself (a mouse, a tap, or a pad's A). */
    readonly fieldClick = output<void>();
    /** The clear button or Escape emptied the field. */
    readonly cleared = output<void>();

    /** The field's id, for a `<label>` or an `aria-*` elsewhere. */
    readonly fieldId = `lib-game-search-${nextId++}`;

    private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('field');

    /** Focus the field. */
    focus(options?: FocusOptions): void {
        this.field().nativeElement.focus(options);
    }

    /** Empty the field and put focus back in it. */
    clear(): void {
        const had = this.value() !== '';
        this.value.set('');
        // The DOM value too: an untouched binding does not write '' over a
        // field whose model was already ''.
        this.field().nativeElement.value = '';
        this.focus();
        if (had) this.cleared.emit();
    }

    protected onInput(event: Event): void {
        this.value.set((event.target as HTMLInputElement).value);
    }

    protected onKeydown(event: KeyboardEvent): void {
        if (event.key !== 'Escape' || hasModifierKey(event)) return;
        // Empty: nothing to clear, so the key is the enclosing dialog's.
        if (this.value() === '' && this.field().nativeElement.value === '') return;
        event.preventDefault();
        event.stopPropagation();
        this.clear();
    }
}
