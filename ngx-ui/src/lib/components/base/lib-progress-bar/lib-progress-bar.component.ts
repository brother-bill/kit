import {
    ChangeDetectionStrategy,
    Component,
    input,
    ViewEncapsulation,
} from '@angular/core';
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
            [class]="customClass()">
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
}
