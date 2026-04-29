import { ChangeDetectionStrategy, Component, input, ViewEncapsulation } from '@angular/core';
import { MatProgressBarModule } from '@angular/material/progress-bar';

export type ProgressBarMode = 'determinate' | 'indeterminate' | 'buffer' | 'query';
export type ProgressBarColor = 'primary' | 'accent' | 'warn';

@Component({
    selector: 'lib-progress-bar',
    standalone: true,
    exportAs: 'libProgressBar',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MatProgressBarModule],
    template: `
        <mat-progress-bar
            [mode]="mode()"
            [value]="value()"
            [bufferValue]="bufferValue()"
            [color]="color()"
            [class]="customClass()"
            [attr.aria-label]="ariaLabel() || null"
            [attr.aria-labelledby]="ariaLabelledby() || null"
            [attr.aria-valuetext]="ariaValueText() || null">
        </mat-progress-bar>
    `,
    styles: `
        lib-progress-bar {
            display: block;
            width: 100%;
        }
    `,
})
export class LibProgressBarComponent {
    /**
     * Mode of the progress bar.
     * @default 'indeterminate'
     */
    mode = input<ProgressBarMode>('indeterminate');

    /**
     * Value of the progress bar. Defaults to zero. Mirrored to aria-valuenow.
     */
    value = input<number>(0);

    /**
     * Buffer value of the progress bar. Defaults to zero.
     */
    bufferValue = input<number>(0);

    /**
     * Theme color palette for the component.
     * @default 'primary'
     */
    color = input<ProgressBarColor>('primary');

    /**
     * Custom CSS class to apply to the progress bar.
     */
    customClass = input<string>('');

    /**
     * Accessible name for the progress bar (e.g. "Loading transactions").
     * Required for screen readers to know what the progress represents.
     */
    ariaLabel = input<string>('');

    /**
     * ID of an element that labels this progress bar. Use instead of ariaLabel when
     * a visible label exists elsewhere on the page.
     */
    ariaLabelledby = input<string>('');

    /**
     * Custom textual representation of the value (e.g. "42 of 100 records imported").
     * Announced by screen readers in place of the raw percentage. Useful when the
     * percentage alone is meaningless without context.
     */
    ariaValueText = input<string>('');
}
