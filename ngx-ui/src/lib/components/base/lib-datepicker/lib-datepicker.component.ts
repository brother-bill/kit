import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    TemplateRef,
    ViewContainerRef,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    inject,
    input,
    output,
    signal,
    viewChild,
} from '@angular/core';
import type { OverlayRef } from '@angular/cdk/overlay';
import { Overlay } from '@angular/cdk/overlay';
import { TemplatePortal } from '@angular/cdk/portal';
import { FocusTrapFactory, type FocusTrap } from '@angular/cdk/a11y';
import { LibCalendarComponent, type LibCalendarView } from '../lib-calendar/lib-calendar.component';
import type { LibDatepickerInputDirective } from './lib-datepicker-input.directive';
import { LibTranslatePipe } from '../../../providers/lib-translate.pipe';

/**
 * Calendar popup. Hosts a {@link LibCalendarComponent} in a CDK Overlay
 * anchored to its registered input ({@link LibDatepickerInputDirective}) — or,
 * inside a `lib-form-field`, to the field's outlined box, flush on both edges.
 * Native `Date`, no external date adapter.
 *
 * @example
 * ```html
 * <input libInput [libDatepicker]="picker" formControlName="date" />
 * <lib-datepicker-toggle libSuffix [for]="picker" />
 * <lib-datepicker #picker />
 * ```
 */
@Component({
    selector: 'lib-datepicker',
    standalone: true,
    exportAs: 'libDatepicker',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [LibCalendarComponent, LibTranslatePipe],
    template: `
        <ng-template>
            <div class="lib-datepicker-panel" role="dialog" aria-modal="true" [attr.aria-label]="'a11y.choose_date' | translate">
                <lib-calendar
                    [startAt]="startAt()"
                    [selected]="displaySelected()"
                    [minDate]="minDate()"
                    [maxDate]="maxDate()"
                    [startView]="startView()"
                    (selectedChange)="onSelected($event)" />
                @if (withActions()) {
                <div class="lib-datepicker-actions"><ng-content /></div>
                }
            </div>
        </ng-template>
    `,
    styles: [
        `
            .lib-datepicker-panel {
                background: var(--ui-surface-container-high);
                color: var(--ui-on-surface);
                border-radius: 12px;
                box-shadow:
                    0 8px 10px -5px rgba(0, 0, 0, 0.2),
                    0 16px 24px 2px rgba(0, 0, 0, 0.14),
                    0 6px 30px 5px rgba(0, 0, 0, 0.12);
                overflow: hidden;
            }
            /* Fill the pane (min-width = the form field's width) instead of
               the calendar's fixed width, without shrinking below it. */
            .lib-datepicker-panel .lib-calendar {
                width: auto;
                min-width: 18.5rem;
            }
            .lib-datepicker-actions {
                display: flex;
                align-items: center;
                gap: 0.5rem;
                padding: 0.5rem;
                border-top: 1px solid var(--ui-outline-variant);
            }
        `,
    ],
})
export class LibDatepickerComponent {
    private readonly overlay = inject(Overlay);
    private readonly viewContainerRef = inject(ViewContainerRef);
    private readonly focusTrapFactory = inject(FocusTrapFactory);
    private focusTrap: FocusTrap | null = null;

    private readonly panelTemplate = viewChild.required(TemplateRef);

    /** View the calendar opens at. */
    readonly startView = input<LibCalendarView>('month');
    /** Earliest selectable date. */
    readonly minDate = input<Date | null>(null);
    /** Latest selectable date. */
    readonly maxDate = input<Date | null>(null);
    /**
     * Actions mode: a day click sets a *pending* value and keeps the popup open;
     * the consumer commits via `applyPending()` or discards via `cancel()`
     * (wire projected footer buttons to those methods).
     */
    readonly withActions = input(false, { transform: booleanAttribute });
    /**
     * Whether the popup has a (transparent) backdrop that closes it and eats
     * the press. Turn it off only when the host closes the popup on outside
     * presses itself — `lib-date-cell` does, through `LibCellEditPanelRegistry`,
     * so a press on another table row both closes the popup and selects the row.
     */
    readonly hasBackdrop = input(true, { transform: booleanAttribute });

    readonly opened = output<void>();
    readonly closed = output<void>();

    readonly isOpen = signal(false);

    private input2: LibDatepickerInputDirective | null = null;
    private overlayRef?: OverlayRef;

    /** Seeds the calendar's selected/active date from the input on open. */
    protected readonly selected = signal<Date | null>(null);
    /** Pending (uncommitted) selection in actions mode. */
    protected readonly pending = signal<Date | null>(null);
    /** What the calendar highlights — pending in actions mode, else the committed value. */
    protected readonly displaySelected = computed(() =>
        this.withActions() ? this.pending() : this.selected(),
    );
    protected readonly startAt = computed(
        () => this.displaySelected() ?? this.selected() ?? new Date(),
    );

    constructor() {
        inject(DestroyRef).onDestroy(() => this.overlayRef?.dispose());
    }

    /** Called by the input directive to wire the two together. */
    registerInput(input: LibDatepickerInputDirective): void {
        this.input2 = input;
    }

    open(): void {
        if (this.isOpen() || !this.input2) return;
        const current = this.input2.getValue();
        this.selected.set(current);
        this.pending.set(current);

        const box = this.input2.formFieldBox();
        this.overlayRef = this.overlay.create({
            positionStrategy: this.overlay
                .position()
                .flexibleConnectedTo(box ?? this.input2.elementRef)
                .withPositions([
                    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
                    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
                ])
                .withViewportMargin(8)
                .withPush(true),
            scrollStrategy: this.overlay.scrollStrategies.reposition(),
            // In a form field, at least as wide as its box so both edges sit
            // flush; a field narrower than the calendar gets the calendar's width.
            minWidth: box?.getBoundingClientRect().width,
            hasBackdrop: this.hasBackdrop(),
            backdropClass: 'cdk-overlay-transparent-backdrop',
        });

        this.overlayRef.attach(new TemplatePortal(this.panelTemplate(), this.viewContainerRef));
        this.overlayRef.backdropClick().subscribe(() => this.close());
        this.overlayRef.keydownEvents().subscribe(event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                // Consume the key so a containing dialog can't also close.
                event.stopPropagation();
                this.close();
            }
        });

        // The panel is role="dialog": trap Tab inside it while open. Without
        // this the pane sits at the end of the overlay container and Tab
        // walks out to <body>.
        this.focusTrap = this.focusTrapFactory.create(this.overlayRef.overlayElement);

        this.isOpen.set(true);
        this.opened.emit();

        // Move focus into the calendar once rendered: prefer the selected/
        // active day, then the roving-tabindex cell, then the period button
        // (the panel's first focusable). rAF (not setTimeout) so the class
        // bindings the selector relies on have been rendered.
        requestAnimationFrame(() => {
            const pane = this.overlayRef?.overlayElement;
            if (!pane) return;
            const target =
                pane.querySelector<HTMLElement>(
                    '.lib-calendar__cell.is-selected, .lib-calendar__cell[data-active="true"]',
                ) ??
                pane.querySelector<HTMLElement>('.lib-calendar__cell[tabindex="0"]') ??
                pane.querySelector<HTMLElement>('.lib-calendar__period');
            target?.focus();
        });
    }

    /** The open popup's pane, or null while closed. */
    overlayElement(): HTMLElement | null {
        return this.overlayRef?.overlayElement ?? null;
    }

    /**
     * Close the popup. Focus goes back to the input unless `restoreFocus` is
     * false — for a close caused by a press elsewhere, which has already put
     * focus where the user wanted it.
     */
    close(restoreFocus = true): void {
        if (!this.isOpen()) return;
        this.focusTrap?.destroy();
        this.focusTrap = null;
        this.overlayRef?.dispose();
        this.overlayRef = undefined;
        this.isOpen.set(false);
        this.closed.emit();
        if (restoreFocus) this.input2?.focus();
    }

    protected onSelected(date: Date): void {
        if (this.withActions()) {
            // Hold the pick as pending; the consumer commits via applyPending().
            this.pending.set(date);
            return;
        }
        this.input2?.selectDate(date);
        this.close();
    }

    /** Commit the pending selection (actions mode). Wire a footer "OK"/"Apply" button to this. */
    applyPending(): void {
        const pending = this.pending();
        if (pending) {
            this.input2?.selectDate(pending);
        }
        this.close();
    }

    /** Discard the pending selection and close (actions mode). Wire a "Cancel" button to this. */
    cancel(): void {
        this.close();
    }
}
