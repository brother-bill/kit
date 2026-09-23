import type { Signal } from '@angular/core';
import {
    ChangeDetectionStrategy,
    Component,
    Directive,
    ElementRef,
    TemplateRef,
    ViewEncapsulation,
    afterRenderEffect,
    booleanAttribute,
    computed,
    contentChildren,
    effect,
    inject,
    input,
    output,
    signal,
    untracked,
    viewChild,
    viewChildren,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Combobox } from '@angular/aria/combobox';
import { Listbox, Option } from '@angular/aria/listbox';
import { createLibOverlay } from '../../../overlay/lib-overlay-controller';
import { LIB_OVERLAY_ORIGIN, type LibOverlayOrigin } from '../../../overlay/lib-overlay-origin';

/** Option-selected event payload. */
export interface LibAutocompleteSelectedEvent<T = unknown> {
    option: { value: T };
}

/**
 * One autocomplete option. Blueprint component (same pattern as `lib-option`):
 * renders nothing itself — its content is stamped into an Aria `ngOption` row
 * inside the panel.
 */
@Component({
    selector: 'lib-autocomplete-option',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: '<ng-template><ng-content /></ng-template>',
})
export class LibAutocompleteOptionComponent {
    readonly value = input<unknown>();
    readonly disabled = input(false, { transform: booleanAttribute });
    /** Explicit label for typeahead/commit; defaults to the rendered text. */
    readonly label = input<string | undefined>(undefined);
    /** The option's projected content, stamped by the parent autocomplete. */
    readonly content = viewChild.required(TemplateRef);
}

/**
 * Autocomplete panel, built on Angular Aria's combobox + listbox primitives
 * (editable combobox, `filterMode="manual"` — the consumer filters the
 * options). Anchored under the input via {@link LibAutocompleteTriggerDirective};
 * the input keeps focus while `aria-activedescendant` tracks the highlighted
 * option, and the panel is lifted into a CDK overlay while open. `--ui-*` themed.
 *
 * @example
 * ```html
 * <input libInput [libAutocomplete]="auto" [(ngModel)]="q" (ngModelChange)="search($event)" />
 * <lib-autocomplete #auto (optionSelected)="onPick($event)">
 *   @for (o of results(); track o.id) {
 *     <lib-autocomplete-option [value]="o">{{ o.name }}</lib-autocomplete-option>
 *   }
 * </lib-autocomplete>
 * ```
 */
@Component({
    selector: 'lib-autocomplete',
    standalone: true,
    exportAs: 'libAutocomplete',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [NgTemplateOutlet, Combobox, Listbox, Option],
    template: `
        <div class="lib-autocomplete__combobox" ngCombobox filterMode="manual">
            <div
                #panel
                class="lib-autocomplete-panel"
                [class.lib-autocomplete-panel--open]="isOpen()"
                ngListbox
                (valuesChange)="onValuesChange($event)"
                (pointerdown)="onPanelPointerdown($event)"
                (click)="onPanelClick($event)">
                <ng-template #optionRow let-opt>
                    <div
                        class="lib-autocomplete-option"
                        ngOption
                        [value]="opt.value()"
                        [disabled]="opt.disabled()"
                        [label]="opt.label()">
                        <ng-container [ngTemplateOutlet]="opt.content()" />
                    </div>
                </ng-template>
                @for (opt of options(); track $index) {
                    <ng-container
                        [ngTemplateOutlet]="optionRow"
                        [ngTemplateOutletContext]="{ $implicit: opt }" />
                }
            </div>
        </div>
    `,
    styleUrl: './lib-autocomplete.component.scss',
})
export class LibAutocompleteComponent {
    readonly optionSelected = output<LibAutocompleteSelectedEvent>();

    protected readonly options = contentChildren(LibAutocompleteOptionComponent, {
        descendants: true,
    });

    /** The Aria combobox orchestrator — the trigger directive drives it. */
    readonly combobox = viewChild(Combobox);
    private readonly listbox = viewChild(Listbox);
    private readonly panelRef = viewChild<ElementRef<HTMLElement>>('panel');
    private readonly optionDirs = viewChildren(Option);

    /** The trigger input, registered by {@link LibAutocompleteTriggerDirective}. */
    readonly triggerElement = signal<HTMLElement | null>(null);
    /**
     * The trigger's containing form field, registered by
     * {@link LibAutocompleteTriggerDirective}: the panel is positioned against
     * and sized from its outlined box. Null when used bare (anchors to the
     * trigger itself).
     */
    readonly triggerOrigin = signal<LibOverlayOrigin | null>(null);

    protected readonly isOpen = computed(() => this.combobox()?.expanded() ?? false);

    private readonly panelOverlay = createLibOverlay({
        panelClass: 'lib-autocomplete-overlay',
        matchTriggerWidth: 'exact',
        trapFocus: false,
        restoreFocus: false,
        initialFocus: 'none',
        onClosed: () => {
            const combobox = this.combobox();
            if (combobox?.expanded()) combobox.close();
        },
    });

    constructor() {
        // Mirror Aria's expanded state into the overlay lift.
        effect(() => {
            const open = this.isOpen();
            untracked(() => {
                const panel = this.panelRef()?.nativeElement;
                if (open && panel) {
                    // Fresh selection session per open: Aria's List.select()
                    // no-ops on an already-selected value, which would swallow
                    // the optionSelected event on a repeat pick.
                    this.listbox()?.values.set([]);
                    this.panelOverlay.open({
                        trigger: this.triggerElement(),
                        origin: this.triggerOrigin()?.overlayOrigin(),
                        element: panel,
                    });
                } else {
                    this.panelOverlay.close({ restoreFocus: false });
                }
            });
        });

        // Keep the aria-activedescendant target scrolled into view.
        afterRenderEffect(() => {
            if (!this.isOpen()) return;
            const active = this.optionDirs().find(o => o.active());
            active?.element.scrollIntoView({ block: 'nearest' });
        });
    }

    /**
     * The panel lives in the overlay container, outside the `ngCombobox`
     * element, so option clicks don't bubble to Aria's container-level click
     * handler — forward them explicitly.
     */
    protected onPanelClick(event: MouseEvent): void {
        this.combobox()?._pattern.onClick(event as PointerEvent);
    }

    /** Keep focus on the input while pressing options (Aria closes on focusout). */
    protected onPanelPointerdown(event: PointerEvent): void {
        event.preventDefault();
    }

    protected onValuesChange(values: unknown[]): void {
        // Empty emissions are the listbox stripping a stale selection when the
        // consumer's filtering swaps the option set — not a user pick.
        if (values.length === 0) return;
        this.optionSelected.emit({ option: { value: values[0] } });
    }
}

/**
 * Connects an `<input>` to a {@link LibAutocompleteComponent}. The Aria
 * combobox's own listeners sit on its container element inside
 * `lib-autocomplete`; since this input lives elsewhere (typically in a
 * `lib-form-field`), the directive forwards the input's events to the pattern
 * and mirrors the combobox ARIA state onto the input.
 */
@Directive({
    selector: 'input[libAutocomplete]',
    standalone: true,
    exportAs: 'libAutocompleteTrigger',
    host: {
        autocomplete: 'off',
        role: 'combobox',
        'aria-autocomplete': 'list',
        '[attr.aria-expanded]': 'isOpen()',
        '[attr.aria-controls]': 'pattern()?.popupId()',
        '[attr.aria-haspopup]': 'pattern()?.hasPopup()',
        '[attr.aria-activedescendant]': 'pattern()?.activeDescendant()',
        '(input)': 'onInput($event)',
        '(keydown)': 'onKeydown($event)',
        '(click)': 'onClick($event)',
        '(focus)': 'onFocus()',
        '(blur)': 'onBlur()',
    },
})
export class LibAutocompleteTriggerDirective {
    private readonly elementRef = inject(ElementRef<HTMLInputElement>);
    private readonly overlayOrigin = inject(LIB_OVERLAY_ORIGIN, { optional: true });

    readonly autocomplete = input.required<LibAutocompleteComponent>({ alias: 'libAutocomplete' });

    protected readonly pattern: Signal<Combobox<unknown>['_pattern'] | undefined> = computed(
        () => this.autocomplete().combobox()?._pattern,
    );

    /** Whether the panel is open. */
    readonly isOpen = computed(() => this.pattern()?.expanded() ?? false);

    constructor() {
        // Register this input as the combobox's input element — the Aria
        // ComboboxInput directive can't be applied here because the input
        // isn't a DI descendant of the combobox container.
        effect(() => {
            const combobox = this.autocomplete().combobox();
            if (!combobox) return;
            untracked(() => {
                // The public type is read-only, but at runtime this is the
                // writable signal Aria's own ComboboxInput sets.
                (
                    combobox._pattern.inputs.inputEl as unknown as {
                        set(el: HTMLInputElement): void;
                    }
                ).set(this.elementRef.nativeElement);
                this.autocomplete().triggerElement.set(this.elementRef.nativeElement);
                this.autocomplete().triggerOrigin.set(this.overlayOrigin);
            });
        });

        // Re-run the pattern's filtering hooks when the typed value or the
        // option set changes (mirrors Aria's ComboboxInput).
        afterRenderEffect(() => {
            const combobox = this.autocomplete().combobox();
            if (!combobox) return;
            combobox._pattern.inputs.inputValue?.();
            const controls = combobox.popup()?._controls();
            if (controls && 'items' in controls) controls.items();
            untracked(() => combobox._pattern.onFilter());
        });
    }

    open(): void {
        this.autocomplete().combobox()?.open();
    }

    close(): void {
        this.autocomplete().combobox()?.close();
    }

    protected onInput(event: Event): void {
        this.pattern()?.onInput(event);
    }

    protected onKeydown(event: KeyboardEvent): void {
        // Collapsed + empty input: Aria would swallow Escape (and "clear" the
        // already-empty input) — let it bubble so a containing dialog closes.
        if (event.key === 'Escape' && !this.isOpen() && !this.elementRef.nativeElement.value) {
            return;
        }
        this.pattern()?.onKeydown(event);
    }

    protected onClick(event: MouseEvent): void {
        this.pattern()?.onClick(event as PointerEvent);
    }

    protected onFocus(): void {
        this.pattern()?.onFocusIn();
        // Open on focus (Material-style; matches this component's original
        // behavior) — the consumer's current results are usually relevant.
        this.autocomplete().combobox()?.open();
    }

    protected onBlur(): void {
        const pattern = this.pattern();
        if (!pattern) return;
        pattern.isFocused.set(false);
        // Close without Aria's blur-side selection commit: blurring should
        // never emit optionSelected (option clicks preventDefault pointerdown,
        // so a real pick never blurs the input).
        if (pattern.expanded()) this.autocomplete().combobox()?.close();
    }
}
