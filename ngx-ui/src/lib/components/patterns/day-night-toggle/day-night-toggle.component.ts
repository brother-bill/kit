import type { ElementRef } from '@angular/core';
import { ChangeDetectionStrategy, Component, output, input, viewChild } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { Observable } from 'rxjs';
import { LibTranslatePipe } from '../../../providers/lib-translate.pipe';

let nextId = 0;

/**
 * Skeuomorphic day/night (light/dark mode) toggle — an illustrated sun/moon
 * switch. The hardcoded colors in its stylesheet are the artwork (night sky,
 * moon, stars), deliberately theme-independent.
 *
 * The control is a native `<input type="checkbox" role="switch">`, visually
 * hidden over the artwork but focusable, named by the visible label
 * ("Dark mode") and on when the theme is dark: a screen reader hears
 * "Dark mode, switch, on/off" (WCAG 4.1.2). Space toggles it natively, Enter
 * too (the APG switch's optional key). Its id is unique per instance.
 *
 * The public API keeps the light-first sense: `isChecked$` true = light, and
 * `checked` emits true when the user switches to light.
 *
 * The label is an input with an English default run through the lib's
 * `translate` pipe: an app with ngx-translate passes its key, one without
 * gets the English.
 */
@Component({
    selector: 'lib-day-night-toggle',
    standalone: true,
    imports: [AsyncPipe, LibTranslatePipe],
    templateUrl: './day-night-toggle.component.html',
    styleUrls: ['./day-night-toggle.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DayNightToggleComponent {
    private readonly toggleCheckbox =
        viewChild.required<ElementRef<HTMLInputElement>>('toggleCheckbox');
    readonly isChecked$ = input<Observable<boolean>>(new Observable());
    /** The switch's visible label and accessible name; on = dark. */
    readonly label = input('Dark mode');
    /** Emits the new light state (true = light) on each user toggle. */
    readonly checked = output<boolean>();

    protected readonly inputId = `lib-day-night-toggle-${nextId++}`;
    protected readonly labelId = `${this.inputId}-label`;

    protected toggle(): void {
        this.checked.emit(!this.toggleCheckbox().nativeElement.checked);
    }

    /** Enter toggles like Space, once per press: auto-repeat would flicker the theme. */
    protected onEnter(event: Event): void {
        event.preventDefault();
        if ((event as KeyboardEvent).repeat) return;
        this.toggleCheckbox().nativeElement.click();
    }
}
