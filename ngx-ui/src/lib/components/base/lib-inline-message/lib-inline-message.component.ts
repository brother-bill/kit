import { ChangeDetectionStrategy, Component, ViewEncapsulation, booleanAttribute, computed, input } from '@angular/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';

export type LibInlineMessageTone = 'error' | 'success' | 'info';

/**
 * A one-line outcome inside a form, dialog or panel: "Couldn't save", "Saved",
 * "3 transactions imported". The small sibling of `lib-alert-banner`, which is
 * for page-level messages with a title, actions and a dismiss button.
 *
 * ## The a11y decisions it makes so a call site does not
 *
 * - **Role from tone.** `error` is `role="alert"` (assertive: the user has to
 *   act on it); `success` and `info` are `role="status"` (polite: they confirm,
 *   they do not interrupt). The role sits on the host, so the element that
 *   appears is the live region and its whole text is read.
 * - **Icon is decoration.** The tone's icon is `aria-hidden`; the words carry
 *   the meaning, never the hue or the glyph alone (WCAG 1.4.1).
 * - **Contrast.** Text is the `on-*-container` color on its `*-container`
 *   tint, the pair the theme generator holds to AA in light, dark and high
 *   contrast.
 *
 * Render it with `@if` when the message exists: inserting a live region with
 * its text is what screen readers announce. Set `[announce]="false"` only for
 * a message that is part of the page from first paint (a static summary) and
 * must not be read out as news.
 *
 * Spacing around it belongs to the layout it sits in; the component sets none.
 *
 * @example
 * ```html
 * @if (error()) {
 *   <lib-inline-message tone="error">{{ error() }}</lib-inline-message>
 * }
 * ```
 */
@Component({
    selector: 'lib-inline-message',
    standalone: true,
    imports: [LibIconComponent],
    exportAs: 'libInlineMessage',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'lib-inline-message',
        '[attr.data-tone]': 'tone()',
        '[attr.role]': 'role()',
    },
    template: `
        <lib-icon class="lib-inline-message__icon" [name]="iconName()" />
        <span class="lib-inline-message__text"><ng-content /></span>
    `,
    styles: `
        .lib-inline-message {
            display: flex;
            align-items: flex-start;
            gap: 0.5rem;
            padding: 0.75rem;
            border-radius: var(--radius-lg, 8px);
            font-size: var(--ui-body-medium-size, 0.875rem);
            line-height: 1.25rem;
        }

        .lib-inline-message__icon {
            flex-shrink: 0;
            width: 1.25rem;
            height: 1.25rem;
            font-size: 1.25rem;
        }

        .lib-inline-message__text {
            flex: 1;
            min-width: 0;
            overflow-wrap: anywhere;
        }

        .lib-inline-message[data-tone='error'] {
            background-color: var(--ui-error-container);
            color: var(--ui-on-error-container);
        }

        .lib-inline-message[data-tone='success'] {
            background-color: var(--ui-success-container);
            color: var(--ui-on-success-container);
        }

        .lib-inline-message[data-tone='info'] {
            background-color: var(--ui-info-container);
            color: var(--ui-on-info-container);
        }

        /* Forced colors flattens the tints; a border keeps the message a box. */
        @media (forced-colors: active) {
            .lib-inline-message {
                border: 1px solid CanvasText;
            }
        }
    `,
})
export class LibInlineMessageComponent {
    /** What kind of outcome this is. Sets the role, the icon and the tint. */
    readonly tone = input<LibInlineMessageTone>('error');

    /** Replace the tone's icon. The icon stays decorative either way. */
    readonly icon = input<string>();

    /**
     * Expose the message as a live region (the default). `false` drops the
     * role, for a message present from first paint that is not news.
     */
    readonly announce = input(true, { transform: booleanAttribute });

    protected readonly role = computed(() => {
        if (!this.announce()) return null;
        return this.tone() === 'error' ? 'alert' : 'status';
    });

    protected readonly iconName = computed(() => {
        const custom = this.icon();
        if (custom) return custom;
        switch (this.tone()) {
            case 'success':
                return 'check_circle';
            case 'info':
                return 'info';
            default:
                return 'error';
        }
    });
}
