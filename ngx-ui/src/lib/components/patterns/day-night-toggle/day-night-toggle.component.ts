import type { ElementRef, OnDestroy } from '@angular/core';
import { ChangeDetectionStrategy, Component, ViewChild, output, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Observable, Subject } from 'rxjs';

/**
 *
 */
@Component({
    selector: 'lib-day-night-toggle',
    standalone: true,
    imports: [CommonModule],
    templateUrl: './day-night-toggle.component.html',
    styleUrls: ['./day-night-toggle.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DayNightToggleComponent implements OnDestroy {
    @ViewChild('toggleCheckbox', { static: true }) toggleCheckbox!: ElementRef;
    readonly isChecked$ = input<Observable<boolean>>(new Observable());
    readonly checked = output<boolean>();

    private destroy$ = new Subject<void>();

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }

    toggle($e?: Event): void {
        $e?.stopPropagation();
        this.checked.emit(this.toggleCheckbox.nativeElement.checked);
    }
}
