import {
    ChangeDetectionStrategy,
    Component,
    Directive,
    ElementRef,
    InjectionToken,
    TemplateRef,
    ViewContainerRef,
    ViewEncapsulation,
    booleanAttribute,
    inject,
    input,
    output,
    signal,
    viewChild,
} from '@angular/core';
import type { OverlayRef } from '@angular/cdk/overlay';
import { Overlay } from '@angular/cdk/overlay';
import { TemplatePortal } from '@angular/cdk/portal';

/** Material-compatible option-selected payload. */
export interface LibAutocompleteSelectedEvent<T = unknown> {
    option: { value: T };
}

/** What an option needs from its autocomplete. */
export interface LibAutocompleteHost {
    select(value: unknown): void;
}

export const LIB_AUTOCOMPLETE = new InjectionToken<LibAutocompleteHost>('LIB_AUTOCOMPLETE');

/**
 * Autocomplete panel — replaces `mat-autocomplete`. A CDK-overlay listbox of
 * projected {@link LibAutocompleteOptionComponent}s, anchored under the input via
 * {@link LibAutocompleteTriggerDirective}. `--ui-*` themed.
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
    template: `
        <ng-template>
            <div class="lib-autocomplete-panel" role="listbox" (keydown)="onPanelKeydown($event)">
                <ng-content />
            </div>
        </ng-template>
    `,
    styleUrl: './lib-autocomplete.component.scss',
    providers: [{ provide: LIB_AUTOCOMPLETE, useExisting: LibAutocompleteComponent }],
})
export class LibAutocompleteComponent implements LibAutocompleteHost {
    readonly optionSelected = output<LibAutocompleteSelectedEvent>();

    /** The deferred panel body (attached to the overlay by the trigger). */
    readonly panelTemplate = viewChild.required(TemplateRef);

    /** Set by the trigger so options can close the panel + restore focus. */
    closeFn: (() => void) | null = null;

    select(value: unknown): void {
        this.optionSelected.emit({ option: { value } });
        this.closeFn?.();
    }

    /** Roving focus among option elements inside the panel. */
    protected onPanelKeydown(event: KeyboardEvent): void {
        const panel = event.currentTarget as HTMLElement;
        const options = Array.from(
            panel.querySelectorAll<HTMLElement>('.lib-autocomplete-option:not(.is-disabled)'),
        );
        if (options.length === 0) return;
        const current = options.indexOf(document.activeElement as HTMLElement);
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            options[Math.min(current + 1, options.length - 1)]?.focus();
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (current <= 0) this.closeFn?.();
            else options[current - 1]?.focus();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            this.closeFn?.();
        }
    }
}

/** One autocomplete option. Replaces `mat-option` (inside an autocomplete). */
@Component({
    selector: 'lib-autocomplete-option',
    standalone: true,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div
            class="lib-autocomplete-option"
            role="option"
            [class.is-disabled]="disabled()"
            [attr.tabindex]="disabled() ? null : -1"
            (click)="select()">
            <ng-content />
        </div>
    `,
    host: { class: 'lib-autocomplete-option-host' },
})
export class LibAutocompleteOptionComponent {
    private readonly autocomplete = inject(LIB_AUTOCOMPLETE);

    readonly value = input<unknown>();
    readonly disabled = input(false, { transform: booleanAttribute });

    protected select(): void {
        if (!this.disabled()) {
            this.autocomplete.select(this.value());
        }
    }
}

/**
 * Connects an `<input>` to a {@link LibAutocompleteComponent}, opening a CDK
 * overlay (width-matched to the input) on focus/typing. Replaces `matAutocomplete`.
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
        '(focus)': 'open()',
        '(input)': 'open()',
        '(keydown)': 'onKeydown($event)',
        '(blur)': 'onBlur()',
    },
})
export class LibAutocompleteTriggerDirective {
    private readonly overlay = inject(Overlay);
    private readonly elementRef = inject(ElementRef<HTMLInputElement>);
    private readonly viewContainerRef = inject(ViewContainerRef);

    readonly autocomplete = input.required<LibAutocompleteComponent>({ alias: 'libAutocomplete' });

    readonly isOpen = signal(false);
    private overlayRef?: OverlayRef;

    open(): void {
        const panel = this.autocomplete();
        panel.closeFn = () => this.close();

        if (!this.overlayRef) {
            this.overlayRef = this.overlay.create({
                positionStrategy: this.overlay
                    .position()
                    .flexibleConnectedTo(this.elementRef)
                    .withPositions([
                        { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
                        { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
                    ]),
                scrollStrategy: this.overlay.scrollStrategies.reposition(),
                width: this.elementRef.nativeElement.offsetWidth,
            });
        }
        if (!this.overlayRef.hasAttached()) {
            this.overlayRef.attach(new TemplatePortal(panel.panelTemplate(), this.viewContainerRef));
            this.isOpen.set(true);
        }
    }

    close(): void {
        if (this.overlayRef?.hasAttached()) {
            this.overlayRef.detach();
        }
        this.isOpen.set(false);
        this.elementRef.nativeElement.focus();
    }

    protected onKeydown(event: KeyboardEvent): void {
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            this.open();
            // Move focus into the first option.
            setTimeout(() => {
                this.overlayRef?.overlayElement
                    .querySelector<HTMLElement>('.lib-autocomplete-option:not(.is-disabled)')
                    ?.focus();
            }, 0);
        } else if (event.key === 'Escape') {
            this.close();
        }
    }

    protected onBlur(): void {
        // Delay so an option click (which blurs the input) registers first.
        setTimeout(() => {
            const active = document.activeElement;
            const inPanel = this.overlayRef?.overlayElement.contains(active);
            if (!inPanel) {
                this.overlayRef?.detach();
                this.isOpen.set(false);
            }
        }, 150);
    }
}
