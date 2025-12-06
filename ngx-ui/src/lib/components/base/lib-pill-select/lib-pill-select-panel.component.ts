import { Listbox, Option } from '@angular/aria/listbox';
import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    input,
    model,
    output,
    signal,
    viewChild,
    viewChildren,
    ViewEncapsulation,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { PillSelectOption } from './lib-pill-select.component';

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
 * <lib-pill-select-panel #panel [triggerElement]="trigger" [options]="options" />
 * ```
 */
@Component({
    selector: 'lib-pill-select-panel',
    standalone: true,
    imports: [Listbox, Option, MatIconModule],
    host: {
        class: 'lib-pill-select-panel-host',
        '[style.position]': '"absolute"',
        '[style.top]': '"100%"',
        '[style.left]': '"0"',
        '[style.zIndex]': '"1000"',
        '[style.width]': '"0"',
        '[style.height]': '"0"',
        '[style.overflow]': '"visible"',
    },
    template: `
        <div class="lib-pill-select-popup" [class.is-open]="isOpen()">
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
                    <mat-icon class="option-icon">{{ option.icon }}</mat-icon>
                    }
                    <span class="option-text">{{ option.label }}</span>
                    <mat-icon class="option-check">check</mat-icon>
                </div>
                }
            </div>
        </div>
    `,
    styles: [
        `
            .lib-pill-select-popup {
                padding: 0.5rem;
                margin-top: 4px;
                border-radius: 0.5rem;
                background-color: var(--mat-sys-surface-container);
                border: 1px solid color-mix(in srgb, var(--mat-sys-on-surface) 12%, transparent);
                box-shadow: 0px 5px 15px rgba(0, 0, 0, 0.3);
                font-size: 0.9rem;
                overflow: hidden;
                box-sizing: border-box;
                width: max-content;
                min-width: 100%;

                /* Hidden state */
                max-height: 0;
                opacity: 0;
                visibility: hidden;
                pointer-events: none;
                transition: max-height 150ms ease-in, opacity 150ms ease-in, visibility 0s 150ms;

                &.is-open {
                    max-height: 11rem;
                    opacity: 1;
                    visibility: visible;
                    pointer-events: auto;
                    transition: max-height 150ms ease-out, opacity 25ms ease-out, visibility 0s;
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
                            var(--mat-sys-on-surface) 8%,
                            transparent
                        );
                    }

                    &[data-active='true'] {
                        outline-offset: -2px;
                        outline: 2px solid var(--mat-sys-primary);
                    }

                    &[aria-selected='true'] {
                        color: var(--mat-sys-primary);
                        background-color: color-mix(
                            in srgb,
                            var(--mat-sys-primary) 8%,
                            transparent
                        );
                    }

                    &:not([aria-selected='true']) .option-check {
                        display: none;
                    }
                }

                .option-icon {
                    font-size: 1.25rem;
                    width: 1.25rem;
                    height: 1.25rem;
                    line-height: 1;
                    color: var(--mat-sys-on-surface-variant);
                }

                .option-check {
                    font-size: 1.125rem;
                    width: 1.125rem;
                    height: 1.125rem;
                    line-height: 1;
                    margin-left: auto;
                    color: var(--mat-sys-primary);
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

    /** Label shown when no selection */
    label = input<string>('Select');

    /** Whether the component is disabled */
    disabled = input<boolean>(false);

    /** External trigger element for overlay positioning */
    triggerElement = input<HTMLElement>();

    /** Emitted when selection changes */
    valueChange = output<string | null>();

    /** Reference to the listbox */
    listbox = viewChild<Listbox<string>>(Listbox);

    /** Reference to options */
    optionRefs = viewChildren<Option<string>>(Option);

    /** Element ref for outside click detection */
    private elementRef = inject(ElementRef);

    /** Destroy ref for cleanup */
    private destroyRef = inject(DestroyRef);

    /** Whether the popup is open */
    isOpen = signal(false);

    /** Internal selected values array (listbox expects array) */
    selectedValues = signal<string[]>([]);

    /** Cleanup function for document listeners */
    private cleanupListeners: (() => void) | null = null;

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

        // Focus management when popup opens/closes
        afterRenderEffect(() => {
            const open = this.isOpen();
            if (open) {
                setTimeout(() => {
                    // With focusMode="roving", focus the active option directly
                    const optionRefs = this.optionRefs();
                    if (optionRefs.length === 0) return;
                    const activeOption = optionRefs.find(opt => opt.active()) ?? optionRefs[0];
                    const el = activeOption.element;

                    // Focus without scrolling first
                    el.focus({ preventScroll: true });

                    // Only scroll if element is outside the visible scroll area
                    const container = this.listbox()?.element;
                    if (container) {
                        const containerRect = container.getBoundingClientRect();
                        const elRect = el.getBoundingClientRect();
                        const isAbove = elRect.top < containerRect.top;
                        const isBelow = elRect.bottom > containerRect.bottom;
                        if (isAbove || isBelow) {
                            el.scrollIntoView({ block: 'nearest' });
                        }
                    }
                }, 50);
                this.setupEventHandlers();
            } else {
                this.cleanupEventHandlers();
                // Reset scroll position after close animation
                setTimeout(() => this.listbox()?.element.scrollTo(0, 0), 150);
            }
        });

        // Cleanup on destroy
        this.destroyRef.onDestroy(() => {
            this.cleanupEventHandlers();
        });
    }

    /** Handle selection change from listbox */
    protected onSelectionChange(): void {
        const values = this.selectedValues();
        const newValue = values.length > 0 ? values[0] : null;
        this.value.set(newValue);
        this.valueChange.emit(newValue);
        // Close after selection (single select behavior)
        this.close();
    }

    /** Toggle the popup open/closed */
    toggle(): void {
        if (this.disabled()) return;
        this.isOpen.update(v => !v);
    }

    /** Open the popup */
    open(): void {
        if (this.disabled()) return;
        this.isOpen.set(true);
    }

    /** Close the popup and optionally return focus to trigger */
    close(returnFocus = true): void {
        this.isOpen.set(false);
        if (returnFocus) {
            setTimeout(() => this.triggerElement()?.focus(), 0);
        }
    }

    /** Clear selection */
    clear(): void {
        this.value.set(null);
        this.selectedValues.set([]);
        this.valueChange.emit(null);
    }

    /** Clear and close */
    clearAndClose(event?: Event): void {
        event?.stopPropagation();
        event?.preventDefault();
        this.clear();
        this.close();
    }

    /**
     * Setup keyboard, click, and focusout handlers.
     *
     * Key handling strategy:
     * - Capture phase (true): Escape, Tab, Left/Right - we handle before Angular Aria
     * - Bubble phase (false): Up/Down/Home/End - Angular Aria handles first, then we stop propagation
     *
     * This ensures listbox arrow navigation works while preventing grid from also responding.
     */
    private setupEventHandlers(): void {
        const keyHandler = (event: KeyboardEvent) => {
            if (!this.isOpen()) return;

            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                this.close();
                return;
            }

            if (event.key === 'Tab') {
                this.close(false);
                return;
            }

            // Left/Right: close popup and navigate to adjacent grid pill
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault();
                event.stopPropagation();
                this.isOpen.set(false);

                // Re-dispatch on trigger so grid handles navigation
                const trigger = this.triggerElement();
                if (trigger) {
                    trigger.focus();
                    trigger.dispatchEvent(
                        new KeyboardEvent('keydown', {
                            key: event.key,
                            code: event.code,
                            bubbles: true,
                            cancelable: true,
                        }),
                    );
                }
                return;
            }
        };

        // Runs after Angular Aria listbox handles arrow navigation
        const arrowKeyHandler = (event: KeyboardEvent) => {
            if (!this.isOpen()) return;

            // Prevent grid from also handling vertical navigation
            if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
                event.stopPropagation();
            }
        };

        const clickHandler = (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            const hostEl = this.elementRef.nativeElement;
            const triggerEl = this.triggerElement();
            if (!hostEl.contains(target) && !triggerEl?.contains(target)) {
                this.close();
            }
        };

        const focusoutHandler = (event: FocusEvent) => {
            if (!this.isOpen()) return;

            const relatedTarget = event.relatedTarget as HTMLElement | null;
            const hostEl = this.elementRef.nativeElement;
            const triggerEl = this.triggerElement();

            // Close if focus moves outside panel and trigger
            if (
                !relatedTarget ||
                (!hostEl.contains(relatedTarget) && !triggerEl?.contains(relatedTarget))
            ) {
                setTimeout(() => {
                    if (
                        !hostEl.contains(document.activeElement) &&
                        !triggerEl?.contains(document.activeElement)
                    ) {
                        this.close(false);
                    }
                }, 0);
            }
        };

        document.addEventListener('keydown', keyHandler, true);
        document.addEventListener('keydown', arrowKeyHandler, false);
        document.addEventListener('click', clickHandler, true);
        this.elementRef.nativeElement.addEventListener('focusout', focusoutHandler);

        this.cleanupListeners = () => {
            document.removeEventListener('keydown', keyHandler, true);
            document.removeEventListener('keydown', arrowKeyHandler, false);
            document.removeEventListener('click', clickHandler, true);
            this.elementRef.nativeElement.removeEventListener('focusout', focusoutHandler);
        };
    }

    /** Cleanup event handlers */
    private cleanupEventHandlers(): void {
        this.cleanupListeners?.();
        this.cleanupListeners = null;
    }
}
