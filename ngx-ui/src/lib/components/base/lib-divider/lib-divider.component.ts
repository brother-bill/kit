import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
    booleanAttribute,
    input,
} from '@angular/core';

/**
 * Framework-neutral separator line, themed with `--ui-outline-variant`. No
 * Angular Material dependency. Replaces `mat-divider`.
 *
 * @example
 * ```html
 * <lib-divider />
 * <lib-divider vertical />
 * ```
 */
@Component({
    selector: 'lib-divider',
    standalone: true,
    exportAs: 'libDivider',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: '',
    styles: `
        lib-divider {
            display: block;
            height: 0;
            margin: 0;
            border-top: 1px solid var(--ui-outline-variant);
        }

        lib-divider.lib-divider--vertical {
            display: inline-block;
            align-self: stretch;
            width: 0;
            height: auto;
            border-top: 0;
            border-left: 1px solid var(--ui-outline-variant);
        }
    `,
    host: {
        role: 'separator',
        '[attr.aria-orientation]': "vertical() ? 'vertical' : 'horizontal'",
        '[class.lib-divider--vertical]': 'vertical()',
    },
})
export class LibDividerComponent {
    /** Render a vertical separator instead of the default horizontal rule. */
    vertical = input(false, { transform: booleanAttribute });
}
