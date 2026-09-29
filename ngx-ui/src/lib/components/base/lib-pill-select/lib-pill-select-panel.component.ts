import { Listbox, Option } from '@angular/aria/listbox';
import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    type ElementRef,
    input,
    model,
    signal,
    viewChild,
    viewChildren,
    ViewEncapsulation,
} from '@angular/core';
import { createLibOverlay } from '../../../overlay/lib-overlay-controller';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import type { PillSelectOption } from './lib-pill-select.types';

/**
 * Headless single-select dropdown panel component.
 *
 * This component only renders the popup/panel portion. The trigger button should be
 * provided externally and connected via the triggerElement input.
 * This allows the trigger to be directly focusable by the grid.
 *
 * Usage:
 * ```html
 * <button #trigger (click)="panel.toggle()" (keydown.enter)="panel.open()">
 *   {{ panel.displayValue() }}
 * </button>
 * <lib-pill-select-panel
 *   #panel
 *   [label]="'my.label.key' | translate"
 *   [triggerElement]="trigger"
 *   [options]="options" />
 * ```
 */
@Component({
    selector: 'lib-pill-select-panel',
    standalone: true,
    imports: [Listbox, Option, LibIconComponent],
    host: {
        class: 'lib-pill-select-panel-host',
    },
    template: `
        <div
            #popup
            class="lib-pill-select-popup"
            [class.is-open]="isOpen()"
            (keydown)="onPanelKeydown($event)">
            <div
                ngListbox
                selectionMode="explicit"
                focusMode="roving"
                [(values)]="selectedValues"
                (valuesChange)="onSelectionChange()">
                @for (option of options(); track option.value) {
                <div
                    ngOption
                    [value]="option.value"
                    [label]="option.label"
                    [disabled]="option.disabled || false"
                    class="select-option">
                    @if (option.icon) {
                    <lib-icon class="option-icon" [name]="option.icon" />
                    }
                    <span class="option-text">{{ option.label }}</span>
                    <lib-icon class="option-check" name="check" />
                </div>
                }
            </div>
        </div>
    `,
    styles: [
        `
            .lib-pill-select-popup {
                padding: 0.5rem;
                border-radius: 0.5rem;
                background-color: var(--ui-surface-container);
                border: 1px solid color-mix(in srgb, var(--ui-on-surface) 12%, transparent);
                box-shadow: 0px 5px 15px rgba(0, 0, 0, 0.3);
                font-size: 0.9rem;
                overflow: hidden;
                box-sizing: border-box;
                width: max-content;

                /* Hidden state (while parked in the host, i.e. closed) */
                display: none;

                &.is-open {
                    display: block;
                    max-height: 11rem;
                }

                [ngListbox] {
                    gap: 2px;
                    display: flex;
                    flex-direction: column;
                    max-height: calc(11rem - 1rem);
                    overflow-y: auto;

                    &:focus,
                    &:focus-visible {
                        outline: none;
                    }
                }

                [ngOption] {
                    display: flex;
                    cursor: pointer;
                    align-items: center;
                    margin: 1px;
                    padding: 0 1rem;
                    min-height: 2.25rem;
                    border-radius: 0.5rem;
                    gap: 0.5rem;

                    &:hover {
                        background-color: color-mix(
                            in srgb,
                            var(--ui-on-surface) 8%,
                            transparent
                        );
                    }

                    &[aria-selected='true'] {
                        color: var(--ui-primary);
                        background-color: color-mix(
                            in srgb,
                            var(--ui-primary) 8%,
                            transparent
                        );
                    }

                    &:not([aria-selected='true']) .option-check {
                        display: none;
                    }
                }

                /*
                 * Active option ring (Angular Aria's data-active), only while
                 * the listbox holds focus — the same rule as the pill-tree's,
                 * so no filter panel ever shows a ring on an option focus has
                 * not reached. This panel opens with focus on the active
                 * option, so the ring shows from the start. Inset so the
                 * panel's overflow never clips it (WCAG 2.4.11).
                 */
                [ngListbox]:focus-within [ngOption][data-active='true'] {
                    outline-offset: -2px;
                    outline: 2px solid var(--ui-primary);
                }

                .option-icon {
                    font-size: 1.25rem;
                    width: 1.25rem;
                    height: 1.25rem;
                    line-height: 1;
                    color: var(--ui-on-surface-variant);
                }

                .option-check {
                    font-size: 1.125rem;
                    width: 1.125rem;
                    height: 1.125rem;
                    line-height: 1;
                    margin-left: auto;
                    color: var(--ui-primary);
                }

                .option-text {
                    flex: 1;
                }
            }
        `,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
})
export class LibPillSelectPanelComponent {
    /** The options available for selection */
    options = input<PillSelectOption[]>([]);

    /** Currently selected value (single select) */
    value = model<string | null>(null);

    /** Icon displayed on the trigger when nothing selected */
    icon = input<string>('label');

    /**
     * Label shown when no selection.
     *
     * Deliberately NOT `input.required` — same reasoning as
     * `lib-date-range-select-panel`. The documented usage renders the
     * trigger's `{{ panel.displayValue() }}` ABOVE this element (the panel
     * takes the trigger via `[triggerElement]`, so the panel must come
     * second), which means `displayValue()` reads this input during the same
     * change-detection pass, before its binding is applied — and a required
     * input read before it is set throws NG0950. The Storybook stories bound
     * `[label]` perfectly correctly and still rendered an empty crashed story;
     * the read was just earlier than the binding.
     *
     * An empty default resolves in the same pass, so nothing flashes.
     */
    label = input<string>('');

    /** Whether the component is disabled */
    disabled = input<boolean>(false);

    /** External trigger element for overlay positioning */
    triggerElement = input<HTMLElement>();

    // Note: valueChange is automatically created by the `value = model<string | null>()` declaration
    // Do NOT declare a separate `valueChange = output<string | null>()` — it would shadow the model's
    // built-in output, breaking two-way `[(value)]` binding for consumers.

    /** Reference to the listbox */
    listbox = viewChild<Listbox<string>>(Listbox);

    /** Reference to options */
    optionRefs = viewChildren<Option<string>>(Option);

    /** The popup element lifted into the overlay while open */
    private readonly popupEl = viewChild.required<ElementRef<HTMLElement>>('popup');

    /** Whether the popup is open */
    isOpen = signal(false);

    /** Internal selected values array (listbox expects array) */
    selectedValues = signal<string[]>([]);

    /**
     * Shared floating-panel behavior: CDK-overlay positioning, focus trap,
     * Escape (topmost-overlay only), outside-pointer dismissal, focus restore.
     */
    private readonly overlay = createLibOverlay({
        panelClass: 'lib-pill-select-overlay',
        initialFocus: () => {
            // Roving tabindex: focus the active option (or the first).
            const refs = this.optionRefs();
            const active = refs.find(opt => opt.active()) ?? (refs.length > 0 ? refs[0] : undefined);
            return active?.element;
        },
        onClosed: () => {
            this.isOpen.set(false);
            // Reset scroll position for next open
            this.listbox()?.element.scrollTo(0, 0);
        },
    });

    /** Computed display value */
    displayValue = computed(() => {
        const val = this.value();
        if (!val) return this.label();
        const option = this.options().find(o => o.value === val);
        return option?.label ?? this.label();
    });

    /** Computed display icon from selected option */
    displayIcon = computed(() => {
        const val = this.value();
        if (!val) return '';
        const option = this.options().find(o => o.value === val);
        return option?.icon ?? '';
    });

    constructor() {
        // Sync value to selectedValues array
        afterRenderEffect(() => {
            const val = this.value();
            this.selectedValues.set(val ? [val] : []);
        });
    }

    /** Handle selection change from listbox */
    protected onSelectionChange(): void {
        const values = this.selectedValues();
        const newValue = values.length > 0 ? values[0] : null;
        this.value.set(newValue);
        // valueChange is automatically emitted by the model signal
        // Close after selection (single select behavior)
        this.close();
    }

    /** Toggle the popup open/closed */
    toggle(): void {
        if (this.disabled()) return;
        if (this.isOpen()) {
            this.close();
        } else {
            this.open();
        }
    }

    /** Open the popup */
    open(): void {
        if (this.disabled() || this.isOpen()) return;
        this.isOpen.set(true);
        this.overlay.open({
            trigger: this.triggerElement() ?? null,
            element: this.popupEl().nativeElement,
        });
    }

    /** Close the popup and optionally return focus to trigger */
    close(returnFocus = true): void {
        this.overlay.close({ restoreFocus: returnFocus });
    }

    /** Clear selection */
    clear(): void {
        this.value.set(null);
        this.selectedValues.set([]);
        // valueChange is automatically emitted by the model signal
    }

    /** Clear and close */
    clearAndClose(event?: Event): void {
        event?.stopPropagation();
        event?.preventDefault();
        this.clear();
        this.close();
    }

    /**
     * Escape, Tab containment, outside clicks, and focus restore are all
     * handled by the shared overlay controller. The only panel-specific key
     * behavior left is Left/Right: the pill triggers live in a roving
     * `ngGrid` row, so horizontal arrows close the popup and hand the key
     * back to the trigger for grid navigation.
     */
    protected onPanelKeydown(event: KeyboardEvent): void {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        event.stopPropagation();
        const trigger = this.triggerElement();
        this.close();
        trigger?.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: event.key,
                code: event.code,
                bubbles: true,
                cancelable: true,
            }),
        );
    }
}
