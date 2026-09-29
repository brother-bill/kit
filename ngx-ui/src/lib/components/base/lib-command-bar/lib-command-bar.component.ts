import {
    ChangeDetectionStrategy,
    Component,
    ElementRef,
    ViewEncapsulation,
    booleanAttribute,
    inject,
    input,
    model,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { _IdGenerator } from '@angular/cdk/a11y';

/**
 * Bottom-edge command bar: one input, expandable panel.
 *
 * A disclosure + input composition (NOT a dialog): the resting state is a
 * single input line; focusing it expands a projected panel that grows upward
 * from the bar. Focus never leaves the input on expand.
 *
 * Placement variants:
 * - `panelPosition` — `'above'` (default, bottom-edge bar) or `'below'`
 *   (bar above the content it searches; the panel drops down over it).
 * - `autoExpand` — set `false` when the panel would cover the content the
 *   input filters (e.g. live search above a table): the panel then opens
 *   only via `open()` (an explicit action button), never on focus/click.
 * - `withPanel` — set `false` for a bar with no panel of its own (a plain
 *   search field): no region is rendered, the input carries no
 *   `aria-expanded`/`aria-controls` (it would announce a popup that never
 *   opens), and `open()` does nothing.
 *
 * - Escape collapses the panel and is consumed (a containing dialog/page
 *   handler never sees it) — mirrors the library-wide Escape-LIFO contract.
 * - Outside pointerdown or focus leaving the bar collapses it.
 * - `aria-expanded`/`aria-controls` live on the input; the panel is a
 *   labelled `role="region"`.
 *
 * Content slots:
 * - `[libCommandBarPrefix]`  — leading icon/affordance in the bar.
 * - `[libCommandBarActions]` — trailing buttons in the bar (e.g. send).
 * - `[libCommandBarPanel]`   — the expanded panel's content.
 *
 * @example
 * ```html
 * <lib-command-bar
 *     [(value)]="query"
 *     [placeholder]="'Search transactions… or ask AI'"
 *     (submitted)="onSubmit($event)">
 *     <lib-icon libCommandBarPrefix name="search" />
 *     <button libCommandBarActions libBtn appearance="icon" (click)="send()">…</button>
 *     <div libCommandBarPanel>…prompts / conversation…</div>
 * </lib-command-bar>
 * ```
 */
@Component({
    selector: 'lib-command-bar',
    standalone: true,
    exportAs: 'libCommandBar',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (withPanel()) {
        <div
            class="lib-command-bar__panel"
            role="region"
            [id]="panelId"
            [attr.aria-label]="panelLabel() || null"
            [hidden]="!expanded()">
            <ng-content select="[libCommandBarPanel]" />
        </div>
        }
        <div class="lib-command-bar__bar">
            <ng-content select="[libCommandBarPrefix]" />
            <input
                #input
                class="lib-command-bar__input"
                type="text"
                [placeholder]="placeholder()"
                [disabled]="disabled()"
                [attr.aria-label]="inputLabel() || null"
                [attr.aria-expanded]="withPanel() ? expanded() : null"
                [attr.aria-controls]="withPanel() ? panelId : null"
                [value]="value()"
                (input)="onInput($event)"
                (focus)="onInputFocus()"
                (keydown)="onKeydown($event)" />
            <div class="lib-command-bar__actions">
                <ng-content select="[libCommandBarActions]" />
            </div>
        </div>
    `,
    styleUrl: './lib-command-bar.component.scss',
    host: {
        class: 'lib-command-bar',
        '[class.lib-command-bar--expanded]': 'expanded()',
        '[class.lib-command-bar--panel-below]': "panelPosition() === 'below'",
        '(focusout)': 'onFocusout($event)',
        '(pointerdown)': 'onInsidePointerdown()',
        '(document:pointerdown)': 'onDocumentPointerdown($event)',
    },
})
export class LibCommandBarComponent {
    /** Input text (two-way). */
    readonly value = model('');
    /** Placeholder for the resting input. */
    readonly placeholder = input('');
    /** Accessible name for the input (falls back to the placeholder). */
    readonly inputLabel = input<string>('');
    /** Accessible name for the expanded region. */
    readonly panelLabel = input<string>('');
    /** Disable the input. */
    readonly disabled = input(false, { transform: booleanAttribute });
    /** Which side of the bar the panel opens on. */
    readonly panelPosition = input<'above' | 'below'>('above');
    /** Expand automatically on input focus / inside pointerdown. */
    readonly autoExpand = input(true, { transform: booleanAttribute });
    /** Whether the bar has a panel at all; `false` makes it a plain input bar. */
    readonly withPanel = input(true, { transform: booleanAttribute });

    /** Enter pressed in the input (current value). */
    readonly submitted = output<string>();
    /** Expansion state changes. */
    readonly expandedChange = output<boolean>();
    /**
     * The input received focus. Emitted regardless of `autoExpand`, so a host
     * that owns a SECOND surface (e.g. a filter panel anchored under the bar,
     * while the bar's own panel holds something that must not open on focus)
     * can react to focus without re-implementing focus tracking on the host.
     */
    readonly inputFocus = output<void>();

    private readonly host = inject(ElementRef<HTMLElement>).nativeElement;
    private readonly inputRef = viewChild.required<ElementRef<HTMLInputElement>>('input');

    readonly panelId = inject(_IdGenerator).getId('lib-command-bar-panel-');

    private readonly _expanded = signal(false);
    /** Whether the panel is expanded. */
    readonly expanded = this._expanded.asReadonly();

    /** Expand the panel (focus stays wherever it is). */
    open(): void {
        if (this._expanded() || this.disabled() || !this.withPanel()) return;
        this._expanded.set(true);
        this.expandedChange.emit(true);
    }

    /** Collapse the panel. */
    close(): void {
        if (!this._expanded()) return;
        this._expanded.set(false);
        this.expandedChange.emit(false);
    }

    /** Focus the input. */
    focusInput(): void {
        this.inputRef().nativeElement.focus();
    }

    protected onInput(event: Event): void {
        this.value.set((event.target as HTMLInputElement).value);
    }

    protected onInputFocus(): void {
        this.inputFocus.emit();
        if (this.autoExpand()) this.open();
    }

    protected onKeydown(event: KeyboardEvent): void {
        if (event.key === 'Enter') {
            this.submitted.emit(this.value());
            return;
        }
        if (event.key === 'Escape' && this._expanded()) {
            // Consume it: backing out of the panel must never bubble on to
            // close a containing dialog or clear other page state.
            event.preventDefault();
            event.stopPropagation();
            this.close();
        }
    }

    /** Collapse when focus moves outside the whole bar (panel included). */
    protected onFocusout(event: FocusEvent): void {
        const next = event.relatedTarget;
        if (next instanceof Node && this.host.contains(next)) return;
        this.close();
    }

    /** Re-expand when the user points back into the bar while collapsed. */
    protected onInsidePointerdown(): void {
        if (!this.disabled() && this.autoExpand()) this.open();
    }

    protected onDocumentPointerdown(event: PointerEvent): void {
        if (!this._expanded()) return;
        const target = event.target;
        if (target instanceof Node && this.host.contains(target)) return;
        this.close();
    }
}
