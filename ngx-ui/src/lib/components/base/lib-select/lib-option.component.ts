import {
    ChangeDetectionStrategy,
    Component,
    TemplateRef,
    booleanAttribute,
    inject,
    input,
    viewChild,
} from '@angular/core';
import { LibOptgroupComponent } from './lib-optgroup.component';

/**
 * A single option within a {@link LibSelectComponent}. Replaces `mat-option`.
 *
 * Blueprint component (same pattern as `lib-tab`): it renders nothing itself —
 * its projected content is captured in an `<ng-template>` that the parent
 * select stamps into an Angular Aria `ngOption` row inside the listbox panel.
 */
@Component({
    selector: 'lib-option',
    standalone: true,
    exportAs: 'libOption',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: '<ng-template><ng-content /></ng-template>',
})
export class LibOptionComponent {
    /** The value contributed to the select's model when this option is chosen. */
    readonly value = input<unknown>(undefined);

    /** When true the option can't be selected. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /**
     * Explicit label for the trigger display + typeahead. Defaults to the
     * rendered option text, so it's only needed when the content isn't
     * plain text (e.g. icon + text where only part should be announced).
     */
    readonly label = input<string | undefined>(undefined);

    /** The option's projected content, stamped by the parent select. */
    readonly content = viewChild.required(TemplateRef);

    /** The optgroup this option is declared inside, if any. */
    readonly group = inject(LibOptgroupComponent, { optional: true });
}
