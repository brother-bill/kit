import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    input,
    output,
} from '@angular/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';
import { LibTranslatePipe } from '../../../providers/lib-translate.pipe';

export type LibInlineMessageTone = 'error' | 'success' | 'info';

/**
 * A one-line outcome inside a form, dialog or panel: "Couldn't save", "Saved",
 * "3 transactions imported". The small sibling of `lib-alert-banner`, which is
 * for page-level messages with a title or actions.
 *
 * ## The a11y decisions it makes so a call site does not
 *
 * - **Role from tone.** `error` is `role="alert"` (assertive: the user has to
 *   act on it); `success` and `info` are `role="status"` (polite: they confirm,
 *   they do not interrupt). The role sits on `.lib-inline-message__body`, the
 *   icon and the words, and nothing else: the whole message is read, and
 *   nothing that is not the message is.
 * - **The dismiss button is outside the live region.** `dismissible` renders
 *   it as a sibling of the body, inside the tinted box but never inside the
 *   `alert`/`status` element: a control inside a live region is read out as
 *   part of the message ("Upload failed, Dismiss, button") and some screen
 *   readers re-announce the region when focus lands on it. Never project a
 *   button into the message; use `dismissible`.
 * - **Icon is decoration.** The tone's icon is `aria-hidden`; the words carry
 *   the meaning, never the hue or the glyph alone (WCAG 1.4.1).
 * - **Contrast.** Text is the `on-*-container` color on its `*-container`
 *   tint, the pair the theme generator holds to AA in light, dark and high
 *   contrast.
 *
 * Render it with `@if` when the message exists: inserting a live region with
 * its text is what screen readers announce.
 *
 * ## The non-live variant: `[announce]="false"`
 *
 * Drops the role, so the message is plain content, read in reading order and
 * never as news. Use it for:
 *
 * - a **static note**: part of the content it sits in, not the outcome of
 *   something the user just did ("pg_stat_statements is not installed",
 *   "this cluster is not CloudNativePG"). A page that loads several of these
 *   must not read each one out on arrival;
 * - a message **inside a persistent live region** the call site already owns
 *   (a `role="status"` wrapper), where a second, nested region can make it be
 *   read twice.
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
    imports: [LibIconComponent, LibBtnDirective, LibTranslatePipe],
    exportAs: 'libInlineMessage',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'lib-inline-message',
        '[attr.data-tone]': 'tone()',
    },
    template: `
        <div class="lib-inline-message__body" [attr.role]="role()">
            <lib-icon class="lib-inline-message__icon" [name]="iconName()" />
            <span class="lib-inline-message__text"><ng-content /></span>
        </div>
        @if (dismissible()) {
            <button
                libBtn="neutral"
                appearance="icon"
                type="button"
                class="lib-inline-message__dismiss"
                [attr.aria-label]="dismissLabel() | translate"
                (click)="dismissed.emit()">
                <lib-icon name="close" />
            </button>
        }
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

        .lib-inline-message__body {
            flex: 1;
            min-width: 0;
            display: flex;
            align-items: inherit;
            gap: 0.5rem;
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

        /* The tinted box has padding; pull the 40px icon button into it so a
           dismissible message stays compact. The colour is the box's own
           on-container text colour, AA on its tint (the icon button's default
           on-surface-variant is not guaranteed 3:1 on an error container).
           Two classes so it wins over .lib-btn--icon whatever the order. */
        .lib-inline-message .lib-inline-message__dismiss {
            flex-shrink: 0;
            margin: -0.5rem -0.5rem -0.5rem 0;
            color: inherit;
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
     * Expose the message as a live region (the default). `false` is the
     * non-live variant: no role, for a static note that is part of the
     * content rather than news, or a message inside a live region the call
     * site already owns.
     */
    readonly announce = input(true, { transform: booleanAttribute });

    /**
     * Show a dismiss button after the message, outside its live region. The
     * component does not hide itself: handle `dismissed` and stop rendering it.
     */
    readonly dismissible = input(false, { transform: booleanAttribute });

    /** Accessible name of the dismiss button: a translation key or plain text. */
    readonly dismissLabel = input('a11y.dismiss_alert');

    /** The user pressed the dismiss button. */
    readonly dismissed = output<void>();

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
