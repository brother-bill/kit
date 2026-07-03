import type { ElementRef } from '@angular/core';
import { ChangeDetectionStrategy, Component, output, input, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Observable } from 'rxjs';

/**
 * Skeuomorphic day/night (light/dark mode) toggle — an illustrated sun/moon
 * switch. The hardcoded colors in its stylesheet are the artwork (night sky,
 * moon, stars), deliberately theme-independent.
 */
@Component({
    selector: 'lib-day-night-toggle',
    standalone: true,
    imports: [CommonModule],
    templateUrl: './day-night-toggle.component.html',
    styleUrls: ['./day-night-toggle.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DayNightToggleComponent {
    private readonly toggleCheckbox =
        viewChild.required<ElementRef<HTMLInputElement>>('toggleCheckbox');
    readonly isChecked$ = input<Observable<boolean>>(new Observable());
    readonly checked = output<boolean>();

    toggle($e?: Event): void {
        $e?.stopPropagation();
        this.checked.emit(this.toggleCheckbox().nativeElement.checked);
    }
}
