import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Groups related {@link LibOptionComponent}s under a label inside a
 * {@link LibSelectComponent}. Replaces `mat-optgroup`.
 *
 * Blueprint component: it renders no UI of its own — the parent select stamps
 * a `role="group"` wrapper with this label around the group's option rows.
 * (`<ng-content />` is still rendered so the projected `lib-option` blueprints
 * are instantiated; they render nothing.)
 */
@Component({
    selector: 'lib-optgroup',
    standalone: true,
    exportAs: 'libOptgroup',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: '<ng-content />',
})
export class LibOptgroupComponent {
    /** Group heading text. */
    readonly label = input<string>('');
}
