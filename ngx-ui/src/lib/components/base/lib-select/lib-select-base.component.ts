import type { OnDestroy, AfterViewInit } from '@angular/core';
import { Directive, ElementRef, inject, signal, computed, input, Injector } from '@angular/core';
import type { ControlValueAccessor } from '@angular/forms';
import { NgControl } from '@angular/forms';
import type { MatFormFieldControl } from '@angular/material/form-field';
import type { Highlightable, ListKeyManagerOption } from '@angular/cdk/a11y';
import { FocusMonitor } from '@angular/cdk/a11y';
import type { OverlayRef } from '@angular/cdk/overlay';
import { Overlay } from '@angular/cdk/overlay';
import { Subject } from 'rxjs';

export interface SelectOption<T = unknown> {
    id: string;
    label: string;
    value: T;
    disabled?: boolean;
    ariaLabel?: string;
}

export interface TreeSelectOption<T = unknown> extends SelectOption<T> {
    children?: TreeSelectOption<T>[];
    level?: number;
    expanded?: boolean;
    parentSelectable?: boolean;
}

export interface SelectConfig {
    /** Whether to allow clearing the selection */
    allowClear?: boolean;
    /** Whether to close on selection */
    closeOnSelect?: boolean;
    /** Custom overlay width */
    overlayWidth?: number | string;
    /** Panel class for overlay */
    panelClass?: string | string[];
}

/**
 * Wrapper class for select options that implements Highlightable
 * for use with ActiveDescendantKeyManager
 */
export class SelectOptionWrapper<T = unknown> implements Highlightable, ListKeyManagerOption {
    constructor(public option: SelectOption<T>) {}

    /**
     * Always return false so disabled options can be navigated to via keyboard.
     * The actual disabled state is checked in the option itself and prevents selection.
     * This improves accessibility by allowing users to discover all options.
     */
    readonly disabled = false;

    getLabel(): string {
        return this.option.label;
    }

    setActiveStyles(): void {
        // Managed via aria-activedescendant, no direct DOM manipulation needed
    }

    setInactiveStyles(): void {
        // Managed via aria-activedescendant, no direct DOM manipulation needed
    }
}

@Directive()
export abstract class LibSelectBase<T, TOption extends SelectOption<T> = SelectOption<T>>
    implements MatFormFieldControl<T>, ControlValueAccessor, OnDestroy, AfterViewInit
{
    protected overlay = inject(Overlay);
    protected focusMonitor = inject(FocusMonitor);
    protected elementRef = inject(ElementRef);
    protected injector = inject(Injector);

    ngControl: NgControl | null = null;

    // MatFormFieldControl required properties
    readonly stateChanges = new Subject<void>();
    readonly id = `lib-select-${Math.random().toString(36).slice(2)}`;
    readonly overlayId = `${this.id}-overlay`;
    abstract readonly controlType: string;

    // Private signals for internal state
    private _focused = signal(false);
    private _disabled = signal(false);
    private _required = signal(false);
    private _value = signal<T | null>(null);
    private _errorState = signal(false);
    private _userAriaDescribedBy = signal<string>('');
    private _placeholder = signal<string>('');
    protected activeDescendant = signal<string | null>(null);
    protected isOpen = signal(false);

    // MatFormFieldControl properties as getters
    get focused(): boolean {
        return this._focused();
    }

    get disabled(): boolean {
        return this._disabled();
    }

    get required(): boolean {
        return this._required();
    }

    get value(): T | null {
        return this._value();
    }

    get errorState(): boolean {
        return this._errorState();
    }

    get placeholder(): string {
        return this._placeholder();
    }

    get empty(): boolean {
        return this._value() == null;
    }

    get shouldLabelFloat(): boolean {
        return !this.empty || this.isOpen();
    }

    // Inputs
    options = input.required<TOption[]>();
    config = input<SelectConfig>({
        closeOnSelect: true,
        allowClear: false,
    });

    // Computed values for display
    protected displayValue = computed(() => this.getDisplayValue(this._value()));

    protected overlayRef?: OverlayRef;
    // ControlValueAccessor callbacks - noop until registerOnChange/registerOnTouched called
    protected onChange: (value: T | null) => void = () => {
        /* noop */
    };
    protected onTouched: () => void = () => {
        /* noop */
    };
    private isInitialized = false;

    ngAfterViewInit(): void {
        // Defer setup to next tick to avoid ExpressionChangedAfterItHasBeenCheckedError
        // This ensures MatFormField completes its initialization first
        queueMicrotask(() => {
            // Get NgControl from injector to avoid circular dependency
            this.ngControl = this.injector.get(NgControl, null, { optional: true, self: true });

            // Monitor focus state
            this.focusMonitor.monitor(this.elementRef, true).subscribe(origin => {
                this._focused.set(!!origin);
                if (!origin) {
                    this.onTouched();
                }
                this.stateChanges.next();
            });

            // Update error state based on form control status changes
            if (this.ngControl?.control) {
                this.ngControl.control.statusChanges.subscribe(() => {
                    this.updateErrorState();
                });
                this.updateErrorState();
            }

            // Notify initial state
            this.stateChanges.next();
        });
    }

    // ControlValueAccessor implementation
    writeValue(value: T | null): void {
        this._value.set(value);
        this.stateChanges.next();
    }

    registerOnChange(fn: (value: T | null) => void): void {
        this.onChange = fn;
    }

    registerOnTouched(fn: () => void): void {
        this.onTouched = fn;
    }

    setDisabledState(isDisabled: boolean): void {
        this._disabled.set(isDisabled);
        this.stateChanges.next();
    }

    // MatFormFieldControl implementation
    setDescribedByIds(ids: string[]): void {
        this._userAriaDescribedBy.set(ids.join(' '));
    }

    onContainerClick(): void {
        if (!this.disabled) {
            this.toggle();
        }
    }

    get describedBy(): string {
        return this._userAriaDescribedBy();
    }

    // Abstract methods for subclasses to implement
    protected abstract getDisplayValue(value: T | null): string;
    protected abstract createOverlayContent(): void;
    protected abstract getAriaRole(): 'listbox' | 'tree' | 'menu';

    // Shared methods
    open(): void {
        if (this.disabled || this.isOpen()) return;

        const positionStrategy = this.overlay
            .position()
            .flexibleConnectedTo(this.elementRef)
            .withPositions([
                {
                    originX: 'start',
                    originY: 'bottom',
                    overlayX: 'start',
                    overlayY: 'top',
                    offsetY: 8,
                },
                {
                    originX: 'start',
                    originY: 'top',
                    overlayX: 'start',
                    overlayY: 'bottom',
                    offsetY: -8,
                },
            ])
            .withViewportMargin(8)
            .withPush(true);

        // Calculate width: use config override, or trigger width with minimum constraint
        const triggerWidth = this.elementRef.nativeElement.offsetWidth;
        const minWidth = 200;
        const width = this.config().overlayWidth ?? Math.max(triggerWidth, minWidth);

        this.overlayRef = this.overlay.create({
            positionStrategy,
            scrollStrategy: this.overlay.scrollStrategies.reposition(),
            hasBackdrop: true,
            backdropClass: 'cdk-overlay-transparent-backdrop',
            panelClass: this.config().panelClass,
            minWidth,
            width,
        });

        this.createOverlayContent();

        // Delay backdrop click subscription to avoid closing immediately on open click
        setTimeout(() => {
            if (this.overlayRef) {
                this.overlayRef.backdropClick().subscribe(() => this.close());
            }
        }, 0);

        this.overlayRef.keydownEvents().subscribe(event => {
            if (event.key === 'Escape') {
                event.stopPropagation();
                event.preventDefault();
                this.close();
            }
        });

        this.isOpen.set(true);
        this.stateChanges.next();

        // Ensure the trigger element has focus for keyboard navigation
        const trigger = this.elementRef.nativeElement.querySelector('[role="combobox"]');
        if (trigger instanceof HTMLElement) {
            trigger.focus();
        }
    }

    close(): void {
        if (this.overlayRef) {
            this.overlayRef.dispose();
            this.overlayRef = undefined;
        }
        this.isOpen.set(false);
        this.activeDescendant.set(null);
        this.stateChanges.next();

        // Return focus to trigger
        const trigger = this.elementRef.nativeElement.querySelector('[role="combobox"]');
        if (trigger instanceof HTMLElement) {
            trigger.focus();
        }
    }

    toggle(): void {
        if (this.isOpen()) {
            this.close();
        } else {
            this.open();
        }
    }

    protected selectValue(value: T | null): void {
        this._value.set(value);
        this.onChange(value);
        this.onTouched();
        this.updateErrorState();
        this.stateChanges.next();

        if (this.config().closeOnSelect ?? true) {
            this.close();
        }
    }

    protected updateErrorState(): void {
        const control = this.ngControl?.control;
        if (control) {
            this._errorState.set(!!(control.invalid && (control.dirty || control.touched)));
        }
    }

    ngOnDestroy(): void {
        this.stateChanges.complete();
        this.focusMonitor.stopMonitoring(this.elementRef);
        this.close();
    }
}
