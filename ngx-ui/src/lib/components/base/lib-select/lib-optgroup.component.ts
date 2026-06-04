import { ChangeDetectionStrategy, Component, ViewEncapsulation, input } from '@angular/core';

/**
 * Groups related {@link LibOptionComponent}s under a label inside a
 * {@link LibSelectComponent}. Replaces `mat-optgroup`. ARIA `group` with an
 * accessible name.
 */
@Component({
    selector: 'lib-optgroup',
    standalone: true,
    exportAs: 'libOptgroup',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <span class="lib-optgroup__label" aria-hidden="true">{{ label() }}</span>
        <ng-content />
    `,
    styles: `
        lib-optgroup {
            display: block;
        }
        .lib-optgroup__label {
            display: block;
            padding: 0.5rem 0.75rem 0.25rem;
            font-size: 0.75rem;
            font-weight: 600;
            color: var(--ui-on-surface-variant);
        }
    `,
    host: {
        class: 'lib-optgroup',
        role: 'group',
        '[attr.aria-label]': 'label()',
    },
})
export class LibOptgroupComponent {
    /** Group heading text. */
    readonly label = input<string>('');
}
