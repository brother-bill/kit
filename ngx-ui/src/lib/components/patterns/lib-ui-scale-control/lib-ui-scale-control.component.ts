import { PercentPipe } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
    booleanAttribute,
    inject,
    input,
} from '@angular/core';
import {
    LibButtonToggleComponent,
    LibButtonToggleGroupComponent,
} from '../../base/lib-button-toggle/lib-button-toggle.component';
import { LibTranslatePipe } from '../../../providers/lib-translate.pipe';
import { LibUiScaleService } from '../../../services/ui-scale/lib-ui-scale.service';

/**
 * The presets the control offers, as multipliers of the viewport-driven
 * default. 1 is "Default"; the ends are the service's clamp
 * (`UI_SCALE_PREFERENCE_MIN` / `_MAX`).
 */
export const LIB_UI_SCALE_PRESETS: readonly number[] = [0.875, 1, 1.125, 1.25, 1.5];

/** How the percentage labels are formatted: `87.5%`, `100%`, `150%`. */
const PRESET_DIGITS = '1.0-1';
/** The effective size reads as a whole percent: `Text size: 118%`. */
const EFFECTIVE_DIGITS = '1.0-0';

let nextId = 0;

/**
 * The shared settings control for high-DPI scaling: a single-select of
 * presets bound to {@link LibUiScaleService.preference}, inside a group
 * labelled by its visible caption, with the effective size underneath.
 *
 * ```html
 * <lib-ui-scale-control />
 * <lib-ui-scale-control label="Text size" showEffective="false" />
 * ```
 *
 * It needs `provideUiScale()` in the application's providers; without it the
 * service is inert and the control shows the presets but changes nothing
 * (responsive.md, High-DPI scaling).
 *
 * Built on `lib-button-toggle-group`: a `radiogroup` of `radio` buttons,
 * every option a tab stop, Space/Enter selecting, the arrow keys and Home/End
 * moving and selecting. The group takes its accessible name from the visible
 * label (`aria-labelledby`), the Default option's name carries its percentage
 * for a screen reader (`Default (100%)`), and the effective size is a polite
 * live region so a change is announced once, after the selection.
 *
 * Labels are inputs with English defaults, each run through the lib's
 * `translate` pipe: an app with ngx-translate passes its keys, one without
 * gets the English.
 */
@Component({
    selector: 'lib-ui-scale-control',
    standalone: true,
    imports: [PercentPipe, LibTranslatePipe, LibButtonToggleGroupComponent, LibButtonToggleComponent],
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    styleUrl: './lib-ui-scale-control.component.scss',
    host: { class: 'lib-ui-scale-control' },
    template: `
        <span class="lib-ui-scale-control__label" [id]="labelId">{{ label() | translate }}</span>
        <lib-button-toggle-group
            class="lib-ui-scale-control__options"
            [attr.aria-labelledby]="labelId"
            [value]="preference()"
            (valueChange)="onSelect($event)">
            @for (preset of presets(); track preset) {
                <lib-button-toggle [value]="preset">
                    @if (preset === 1) {
                        {{ defaultOptionLabel() | translate
                        }}<span class="lib-ui-scale-control__sr"> ({{ preset | percent: presetDigits }})</span>
                    } @else {
                        {{ preset | percent: presetDigits }}
                    }
                </lib-button-toggle>
            }
        </lib-button-toggle-group>
        @if (showEffective()) {
            <p class="lib-ui-scale-control__effective" aria-live="polite" aria-atomic="true">
                {{ effectiveLabel() | translate }}: {{ effective() | percent: effectiveDigits }}
            </p>
        }
    `,
})
export class LibUiScaleControlComponent {
    private readonly service = inject(LibUiScaleService);

    /** The group's visible caption and accessible name. */
    readonly label = input('Text size');
    /** The label of the 100% preset. */
    readonly defaultOptionLabel = input('Default');
    /** The caption before the effective size, `<effectiveLabel>: 118%`. */
    readonly effectiveLabel = input('Current size');
    /** Show the effective size (preference × viewport default) under the options. */
    readonly showEffective = input(true, { transform: booleanAttribute });
    /** The presets offered, as multipliers; each is clamped by the service on write. */
    readonly presets = input<readonly number[]>(LIB_UI_SCALE_PRESETS);

    protected readonly labelId = `lib-ui-scale-control-label-${nextId++}`;
    protected readonly presetDigits = PRESET_DIGITS;
    protected readonly effectiveDigits = EFFECTIVE_DIGITS;
    protected readonly preference = this.service.preference;
    protected readonly effective = this.service.effective;

    protected onSelect(value: unknown): void {
        if (typeof value === 'number') this.service.preference.set(value);
    }
}
