import { Component, OnInit, inject, output, input } from '@angular/core';

import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatMenuModule } from '@angular/material/menu';
import { provideNativeDateAdapter } from '@angular/material/core';

export interface DateRange {
    start: Date | null;
    end: Date | null;
}

@Component({
    selector: 'lib-date-range-picker',
    standalone: true,
    imports: [
        ReactiveFormsModule,
        MatDatepickerModule,
        MatFormFieldModule,
        MatInputModule,
        MatIconModule,
        MatButtonModule,
        MatTooltipModule,
        MatMenuModule,
    ],
    providers: [provideNativeDateAdapter()],
    templateUrl: './lib-date-range-picker.component.html',
    styleUrls: ['./lib-date-range-picker.component.scss'],
})
export class LibDateRangePickerComponent implements OnInit {
    readonly label = input('Date range');
    readonly startPlaceholder = input('Start date');
    readonly endPlaceholder = input('End date');
    readonly disabled = input(false);
    readonly showPresets = input(false);
    readonly minDate = input<Date>();
    readonly maxDate = input<Date>();
    readonly value = input<DateRange>();
    readonly appearance = input<'fill' | 'outline'>('outline');

    readonly dateRangeChange = output<DateRange>();
    readonly monthStepperClicked = output<'prev' | 'next'>();

    dateRangeForm = new FormGroup({
        start: new FormControl<Date | null>(null),
        end: new FormControl<Date | null>(null),
    });

    ngOnInit() {
        // Set initial value if provided
        const valueValue = this.value();
        if (valueValue) {
            this.dateRangeForm.patchValue({
                start: valueValue.start,
                end: valueValue.end,
            });
        }

        // Emit changes
        this.dateRangeForm.valueChanges.subscribe(value => {
            if (value.start || value.end) {
                this.dateRangeChange.emit({
                    start: value.start || null,
                    end: value.end || null,
                });
            }
        });
    }

    previousMonth() {
        const currentRange = this.dateRangeForm.value;
        const baseDate = currentRange.start || currentRange.end || new Date();

        // Move to first day of previous month
        const newDate = new Date(
            baseDate.getFullYear(),
            baseDate.getMonth() - 1,
            1,
        );
        const lastDay = new Date(
            newDate.getFullYear(),
            newDate.getMonth() + 1,
            0,
        );

        this.dateRangeForm.patchValue({
            start: newDate,
            end: lastDay,
        });

        this.monthStepperClicked.emit('prev');
    }

    nextMonth() {
        const currentRange = this.dateRangeForm.value;
        const baseDate = currentRange.start || currentRange.end || new Date();

        // Move to first day of next month
        const newDate = new Date(
            baseDate.getFullYear(),
            baseDate.getMonth() + 1,
            1,
        );
        const lastDay = new Date(
            newDate.getFullYear(),
            newDate.getMonth() + 1,
            0,
        );

        this.dateRangeForm.patchValue({
            start: newDate,
            end: lastDay,
        });

        this.monthStepperClicked.emit('next');
    }

    // Preset methods
    selectToday() {
        const today = new Date();
        this.dateRangeForm.patchValue({
            start: today,
            end: today,
        });
    }

    selectThisWeek() {
        const now = new Date();
        const dayOfWeek = now.getDay();
        const start = new Date(now);
        start.setDate(now.getDate() - dayOfWeek);
        const end = new Date(now);
        end.setDate(now.getDate() + (6 - dayOfWeek));

        this.dateRangeForm.patchValue({ start, end });
    }

    selectThisMonth() {
        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);

        this.dateRangeForm.patchValue({ start, end });
    }

    selectLastMonth() {
        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const end = new Date(now.getFullYear(), now.getMonth(), 0);

        this.dateRangeForm.patchValue({ start, end });
    }

    selectThisYear() {
        const now = new Date();
        const start = new Date(now.getFullYear(), 0, 1);
        const end = new Date(now.getFullYear(), 11, 31);

        this.dateRangeForm.patchValue({ start, end });
    }

    selectLast30Days() {
        const end = new Date();
        const start = new Date();
        start.setDate(end.getDate() - 29);

        this.dateRangeForm.patchValue({ start, end });
    }

    selectLast90Days() {
        const end = new Date();
        const start = new Date();
        start.setDate(end.getDate() - 89);

        this.dateRangeForm.patchValue({ start, end });
    }

    selectPreset(preset: string) {
        switch (preset) {
            case 'today':
                this.selectToday();
                break;
            case 'yesterday': {
                const yesterday = new Date();
                yesterday.setDate(yesterday.getDate() - 1);
                this.dateRangeForm.patchValue({
                    start: yesterday,
                    end: yesterday,
                });
                break;
            }
            case 'thisWeek':
                this.selectThisWeek();
                break;
            case 'lastWeek': {
                const now = new Date();
                const dayOfWeek = now.getDay();
                const lastWeekStart = new Date(now);
                lastWeekStart.setDate(now.getDate() - dayOfWeek - 7);
                const lastWeekEnd = new Date(now);
                lastWeekEnd.setDate(now.getDate() - dayOfWeek - 1);
                this.dateRangeForm.patchValue({
                    start: lastWeekStart,
                    end: lastWeekEnd,
                });
                break;
            }
            case 'thisMonth':
                this.selectThisMonth();
                break;
            case 'lastMonth':
                this.selectLastMonth();
                break;
            case 'thisQuarter': {
                const currentMonth = new Date().getMonth();
                const currentYear = new Date().getFullYear();
                const quarterStart = new Date(
                    currentYear,
                    Math.floor(currentMonth / 3) * 3,
                    1,
                );
                const quarterEnd = new Date(
                    currentYear,
                    Math.floor(currentMonth / 3) * 3 + 3,
                    0,
                );
                this.dateRangeForm.patchValue({
                    start: quarterStart,
                    end: quarterEnd,
                });
                break;
            }
            case 'lastQuarter': {
                const lastQuarterMonth = new Date().getMonth() - 3;
                const lastQuarterYear =
                    lastQuarterMonth < 0
                        ? new Date().getFullYear() - 1
                        : new Date().getFullYear();
                const lastQuarterStartMonth =
                    lastQuarterMonth < 0
                        ? lastQuarterMonth + 12
                        : lastQuarterMonth;
                const lastQStart = new Date(
                    lastQuarterYear,
                    Math.floor(lastQuarterStartMonth / 3) * 3,
                    1,
                );
                const lastQEnd = new Date(
                    lastQuarterYear,
                    Math.floor(lastQuarterStartMonth / 3) * 3 + 3,
                    0,
                );
                this.dateRangeForm.patchValue({
                    start: lastQStart,
                    end: lastQEnd,
                });
                break;
            }
            case 'thisYear':
                this.selectThisYear();
                break;
            case 'lastYear': {
                const lastYear = new Date().getFullYear() - 1;
                this.dateRangeForm.patchValue({
                    start: new Date(lastYear, 0, 1),
                    end: new Date(lastYear, 11, 31),
                });
                break;
            }
            case 'last30Days':
                this.selectLast30Days();
                break;
            case 'last90Days':
                this.selectLast90Days();
                break;
        }
    }
}
