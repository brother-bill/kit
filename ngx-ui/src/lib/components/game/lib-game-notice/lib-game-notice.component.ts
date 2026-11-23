import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    input,
    output,
} from '@angular/core';
import { LibIconComponent } from '../../base/lib-icon/lib-icon.component';
import { LibGameButtonDirective } from '../lib-game-button/lib-game-button.directive';
import { LibTranslatePipe } from '../../../providers/lib-translate.pipe';

/** What a game notice is saying: a fact, a caution, or a failure. */
export type LibGameNoticeTone = 'info' | 'warn' | 'error';

/**
 * A game-styled notice strip: a short message the game puts over its own
 * view (the servers are slow, a session was lost), in the game's panel look
 * rather than a web page's alert colors. It is `lib-alert-banner`'s shape
 * (title, description, actions, an optional dismiss) for a canvas game,
 * where nothing on the page supplies a font, a text color or a background
 * (an app need not put a look class on `<html>`), so the notice states all
 * three itself.
 *
 * - **Never takes focus, never blocks.** Its box does not take pointer
 *   events, so the game under it stays playable; its actions and the
 *   dismiss button do.
 * - **Announced** as `lib-alert-banner` is: `warn` and `error` are
 *   `role="alert"`, `info` a polite `role="status"`.
 * - **Dismiss**: with `dismissible` a game button (`libGameBtn`, so it draws
 *   the game focus ring) emits `dismissed`; the host removes the notice.
 *   Its accessible name is `dismissLabel` (a key the app's translations
 *   resolve, or plain text, which passes through), else the library's
 *   `a11y.dismiss_alert`.
 * - **Sizes are `em`** off the host's font size, so an app that magnifies
 *   one font size (a canvas sibling) gets the whole notice at that size.
 *   The dismiss button and an action floor at 24 CSS px (WCAG 2.5.8).
 *
 * Content slots: `[libGameNoticeTitle]`, `[libGameNoticeDescription]`,
 * `[libGameNoticeAction]`; anything else still renders, after the
 * description.
 *
 * Look, as custom properties (on the host or any ancestor):
 *
 *   --lib-game-notice-bg            (default --lib-game-menu-bg, else #0b1633)
 *   --lib-game-notice-color         (default --lib-game-menu-color, else #fff)
 *   --lib-game-notice-font-family   (default --lib-game-menu-font-family, else inherit)
 *   --lib-game-notice-border        (default 1px solid rgb(255 255 255 / 0.5))
 *   --lib-game-notice-radius        (default 0.45em)
 *   --lib-game-notice-padding       (default 0.55em 0.75em)
 *   --lib-game-notice-shadow        (default a soft drop shadow)
 *   --lib-game-notice-line-height   (default 1.2)
 *   --lib-game-notice-accent-info   (the icon and edge stripe; default #80d8ff)
 *   --lib-game-notice-accent-warn   (default #ffcc80)
 *   --lib-game-notice-accent-error  (default #ff8a80)
 *
 * The defaults are a dark panel with light text and accents that hold
 * 4.5:1 on it, so a notice is readable over any scene even unthemed. Under
 * a look class the panel is the menu's: `.look-retro`'s is dark and keeps
 * those accents; `.look-material`'s is `--ui-surface-container`, so there the
 * accents default to the theme's `--ui-info`, `--ui-warn` and `--ui-error`.
 * A consumer that sets `--lib-game-notice-bg` sets the accents with it.
 *
 * @example
 * ```html
 * <lib-game-notice tone="warn" dismissible (dismissed)="hide()">
 *   <strong libGameNoticeTitle>The servers are slow</strong>
 *   <span libGameNoticeDescription>Your adventure keeps going on this device.</span>
 *   <a libGameNoticeAction href="/status.html" target="_blank">What's going on?</a>
 * </lib-game-notice>
 * ```
 */
@Component({
    selector: 'lib-game-notice',
    standalone: true,
    imports: [LibIconComponent, LibGameButtonDirective, LibTranslatePipe],
    exportAs: 'libGameNotice',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'lib-game-notice',
        '[attr.data-tone]': 'tone()',
    },
    template: `
        <div class="lib-game-notice__box" [attr.role]="role()" [attr.aria-live]="ariaLive()">
            <span class="lib-game-notice__icon" aria-hidden="true"><lib-icon [name]="iconName()" /></span>
            <div class="lib-game-notice__body">
                <ng-content select="[libGameNoticeTitle]" />
                <ng-content select="[libGameNoticeDescription]" />
                <!-- Catch-all: content in no named slot is still read (lib-alert-banner's reason). -->
                <ng-content />
            </div>
            <div class="lib-game-notice__actions">
                <ng-content select="[libGameNoticeAction]" />
                @if (dismissible()) {
                <button
                    type="button"
                    libGameBtn
                    variant="ghost"
                    class="lib-game-notice__dismiss"
                    [attr.aria-label]="(dismissLabel() || 'a11y.dismiss_alert') | translate"
                    (click)="dismissed.emit()">
                    <lib-icon name="close" />
                </button>
                }
            </div>
        </div>
    `,
    styles: `
        .lib-game-notice {
            display: block;
            box-sizing: border-box;
            max-width: 100%;
            color: var(--lib-game-notice-color, var(--lib-game-menu-color, #fff));
            font-family: var(--lib-game-notice-font-family, var(--lib-game-menu-font-family, inherit));
            line-height: var(--lib-game-notice-line-height, 1.2);
            text-align: start;
        }

        .lib-game-notice[data-tone='info'] {
            --lib-game-notice-accent: var(--lib-game-notice-accent-info, #80d8ff);
        }
        .lib-game-notice[data-tone='warn'] {
            --lib-game-notice-accent: var(--lib-game-notice-accent-warn, #ffcc80);
        }
        .lib-game-notice[data-tone='error'] {
            --lib-game-notice-accent: var(--lib-game-notice-accent-error, #ff8a80);
        }

        /* Under the material look the panel is the menu's
           (--ui-surface-container, light in light mode), so the pastel
           accents above, made for the dark default panel, fall to under 2:1
           on it, and the accent colors the action link's text. The theme's
           own tone colors hold 4.5:1 on that surface in every mode and
           contrast. The retro look's menu panel is dark, so it keeps them. */
        .look-material .lib-game-notice[data-tone='info'] {
            --lib-game-notice-accent: var(--lib-game-notice-accent-info, var(--ui-info, #1565c0));
        }
        .look-material .lib-game-notice[data-tone='warn'] {
            --lib-game-notice-accent: var(--lib-game-notice-accent-warn, var(--ui-warn, #b34c00));
        }
        .look-material .lib-game-notice[data-tone='error'] {
            --lib-game-notice-accent: var(--lib-game-notice-accent-error, var(--ui-error, #ba1a1a));
        }

        .lib-game-notice__box {
            display: flex;
            align-items: flex-start;
            gap: 0.6em;
            box-sizing: border-box;
            padding: var(--lib-game-notice-padding, 0.55em 0.75em);
            border: var(--lib-game-notice-border, 1px solid rgb(255 255 255 / 0.5));
            /* The tone, as an edge stripe as well as the icon's color, so it
               is never told by color alone: the title says it in words. */
            border-inline-start: 0.3em solid var(--lib-game-notice-accent);
            border-radius: var(--lib-game-notice-radius, 0.45em);
            background: var(--lib-game-notice-bg, var(--lib-game-menu-bg, #0b1633));
            box-shadow: var(--lib-game-notice-shadow, 0 0.12em 0.4em rgb(0 0 0 / 0.45));
            pointer-events: none;
            overflow-wrap: anywhere;
        }

        .lib-game-notice__icon {
            flex: 0 0 auto;
            display: flex;
            color: var(--lib-game-notice-accent);
        }

        .lib-game-notice__icon lib-icon {
            font-size: 1.25em;
        }

        .lib-game-notice__body {
            flex: 1 1 auto;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 0.25em;
        }

        .lib-game-notice [libGameNoticeTitle] {
            font-weight: inherit;
            color: inherit;
        }

        .lib-game-notice [libGameNoticeDescription] {
            font-size: 0.85em;
        }

        .lib-game-notice__actions {
            flex: 0 0 auto;
            display: flex;
            align-items: center;
            gap: 0.4em;
        }

        .lib-game-notice [libGameNoticeAction],
        .lib-game-notice__dismiss {
            pointer-events: auto;
            /* A tap target, not only a click one (WCAG 2.5.8). */
            min-block-size: max(24px, 1.6em);
        }

        .lib-game-notice a[libGameNoticeAction] {
            display: inline-flex;
            align-items: center;
            gap: 0.35em;
            padding-inline: 0.35em;
            color: var(--lib-game-notice-accent);
            text-decoration: underline;
            text-underline-offset: 0.15em;
            white-space: nowrap;
        }

        .lib-game-notice__dismiss.lib-game-btn {
            min-inline-size: max(24px, 1.6em);
            padding: 0.2em;
            font-size: 1em;
            line-height: 1;
        }

        .lib-game-notice__dismiss lib-icon {
            font-size: 1em;
        }
    `,
})
export class LibGameNoticeComponent {
    /** What the notice is saying: its icon, its accent and how it is announced. */
    readonly tone = input<LibGameNoticeTone>('info');

    /** Show a dismiss button that emits `dismissed`. */
    readonly dismissible = input(false, { transform: booleanAttribute });

    /** The dismiss button's accessible name, a translation key or plain text; empty uses `a11y.dismiss_alert`. */
    readonly dismissLabel = input<string>('');

    /** The player dismissed the notice; the host removes it. */
    readonly dismissed = output<void>();

    protected readonly role = computed(() => (this.tone() === 'info' ? 'status' : 'alert'));
    protected readonly ariaLive = computed(() => (this.tone() === 'error' ? 'assertive' : 'polite'));
    protected readonly iconName = computed(() => {
        switch (this.tone()) {
            case 'error':
                return 'error';
            case 'warn':
                return 'warning';
            default:
                return 'info';
        }
    });
}
