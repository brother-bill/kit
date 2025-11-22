import {
    Component,
    ViewEncapsulation,
    ChangeDetectionStrategy,
    signal,
    computed,
    output,
    input,
    viewChild,
    effect,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { provideNativeDateAdapter } from '@angular/material/core';
import { LibPillFilterBaseComponent } from './lib-pill-filter-base.component';
import { GoCdkPopoverDirective } from '../lib-cdk-popover/go-cdk-popover.directive';

export interface DateFilterValue {
    preset?: 'today' | 'last7days' | 'last30days' | 'thisYear' | 'lastYear';
    after?: Date | null;
    before?: Date | null;
}

export interface DateFilterChangeEvent {
    value: DateFilterValue;
    label: string;
}

@Component({
    selector: 'lib-date-filter-pill',
    standalone: true,
    imports: [
        CommonModule,
        ReactiveFormsModule,
        MatButtonModule,
        MatIconModule,
        MatCheckboxModule,
        MatDatepickerModule,
        MatFormFieldModule,
        MatInputModule,
        LibPillFilterBaseComponent,
        GoCdkPopoverDirective,
    ],
    providers: [provideNativeDateAdapter()],
    templateUrl: './lib-date-filter-pill.component.html',
    styleUrls: ['./lib-date-filter-pill.component.scss'],
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LibDateFilterPillComponent {
    // Inputs
    readonly label = input('Modified');
    readonly icon = input('event');
    readonly disabled = input(false);
    readonly value = input<DateFilterValue | null>(null);

    // Outputs
    readonly onChange = output<DateFilterChangeEvent>();

    // Popover reference
    readonly popoverDirective = viewChild<GoCdkPopoverDirective>('popoverDirective');

    // Internal state
    readonly menuOpen = signal(false);
    readonly selectedPreset = signal<string | null>(null);

    // Signals for custom date tracking (needed for computed to react)
    private readonly afterDate = signal<Date | null>(null);
    private readonly beforeDate = signal<Date | null>(null);

    // Form for custom date range
    readonly dateForm = new FormGroup({
        after: new FormControl<Date | null>(null),
        before: new FormControl<Date | null>(null),
    });

    // Preset options
    readonly presetOptions = [
        { value: 'today', label: 'Today' },
        { value: 'last7days', label: 'Last 7 days' },
        { value: 'last30days', label: 'Last 30 days' },
        { value: 'thisYear', label: 'This year' },
        { value: 'lastYear', label: 'Last year' },
    ];

    // Display label computation
    readonly displayLabel = computed(() => {
        const preset = this.selectedPreset();
        const after = this.afterDate();
        const before = this.beforeDate();

        // If preset is selected, show its label
        if (preset) {
            const option = this.presetOptions.find(opt => opt.value === preset);
            return option?.label || this.label();
        }

        // If custom dates are set, show date range with hyphen
        if (after || before) {
            if (after && before) {
                return `${this.formatDate(after)} - ${this.formatDate(before)}`;
            } else if (after) {
                return this.formatDate(after);
            } else if (before) {
                return this.formatDate(before);
            }
        }

        return this.label();
    });

    // Has selection state
    readonly hasSelection = computed(() => {
        return (
            this.selectedPreset() !== null ||
            this.afterDate() !== null ||
            this.beforeDate() !== null
        );
    });

    constructor() {
        // Watch for value changes from parent
        effect(() => {
            const val = this.value();
            if (val) {
                this.selectedPreset.set(val.preset || null);
                this.afterDate.set(val.after || null);
                this.beforeDate.set(val.before || null);
                this.dateForm.patchValue(
                    {
                        after: val.after || null,
                        before: val.before || null,
                    },
                    { emitEvent: false }
                );
            }
        });
    }

    protected onPopoverOpened(): void {
        this.menuOpen.set(true);
    }

    protected onPopoverClosed(): void {
        this.menuOpen.set(false);
    }

    protected onPresetClick(preset: string): void {
        // Set preset and sync to custom date inputs
        this.selectedPreset.set(preset);

        // Convert preset to date range and update custom inputs
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        let after: Date | null = null;
        let before: Date | null = null;

        switch (preset) {
            case 'today':
                after = new Date(today);
                before = new Date(today);
                break;
            case 'last7days': {
                const sevenDaysAgo = new Date(today);
                sevenDaysAgo.setDate(today.getDate() - 6);
                after = sevenDaysAgo;
                before = new Date(today);
                break;
            }
            case 'last30days': {
                const thirtyDaysAgo = new Date(today);
                thirtyDaysAgo.setDate(today.getDate() - 29);
                after = thirtyDaysAgo;
                before = new Date(today);
                break;
            }
            case 'thisYear': {
                const year = today.getFullYear();
                after = new Date(year, 0, 1);
                before = new Date(year, 11, 31);
                break;
            }
            case 'lastYear': {
                const lastYear = today.getFullYear() - 1;
                after = new Date(lastYear, 0, 1);
                before = new Date(lastYear, 11, 31);
                break;
            }
        }

        // Update custom date inputs to match preset (one-way sync)
        this.afterDate.set(after);
        this.beforeDate.set(before);
        this.dateForm.patchValue(
            { after, before },
            { emitEvent: false }
        );

        // Immediately emit change and close (like single-select behavior)
        this.emitChange();
        this.closeMenu();
    }

    protected onCustomDateChange(): void {
        // Clear preset when manually changing custom dates
        this.selectedPreset.set(null);

        // Update signals from form values
        this.afterDate.set(this.dateForm.value.after || null);
        this.beforeDate.set(this.dateForm.value.before || null);

        // Immediately emit change (but keep menu open so user can adjust both dates)
        this.emitChange();
    }

    protected clearSelection(): void {
        this.selectedPreset.set(null);
        this.afterDate.set(null);
        this.beforeDate.set(null);
        this.dateForm.patchValue(
            { after: null, before: null },
            { emitEvent: false }
        );
        this.emitChange();
        this.closeMenu();
    }

    private closeMenu(): void {
        this.popoverDirective()?.hide();
    }

    private emitChange(): void {
        const preset = this.selectedPreset();
        const value: DateFilterValue = {
            preset: preset as any,
            after: this.afterDate(),
            before: this.beforeDate(),
        };

        this.onChange.emit({
            value,
            label: this.displayLabel(),
        });
    }

    private formatDate(date: Date): string {
        return new Intl.DateTimeFormat('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        }).format(date);
    }
}
