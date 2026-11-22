import { ChangeDetectionStrategy, Component, ViewEncapsulation, input } from '@angular/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';

export type LibEmptyStateLayout = 'stacked' | 'inline';
export type LibEmptyStateHeadingLevel = 2 | 3 | 4 | 5 | 6;

/** `headingLevel="3"` arrives as a string; anything outside 2..6 means a paragraph. */
function toHeadingLevel(value: number | string | null | undefined): LibEmptyStateHeadingLevel | undefined {
    const n = Number(value);
    return n === 2 || n === 3 || n === 4 || n === 5 || n === 6 ? n : undefined;
}

/**
 * What a list, card or panel shows when it has nothing in it yet: a quiet
 * icon, a sentence saying so, and optionally what to do about it.
 *
 * - `heading`: the one sentence ("No payees yet"). Rendered as a paragraph by
 *   default; give `headingLevel` when the empty state stands in for a section
 *   whose heading is otherwise missing, so the document outline still holds.
 * - `body`: a second, quieter line ("Payees appear as you add transactions").
 *   Anything projected without a slot attribute renders after it, for copy
 *   that needs markup (a link, emphasis).
 * - `[libEmptyStateArt]`: a picture in place of the icon (a character's
 *   portrait, an illustration), drawn above the words. It is decoration like
 *   the icon: mark it `aria-hidden="true"` and size it on the consumer's side.
 *   When both are given, the art comes first and the icon after it.
 * - `[libEmptyStateAction]`: the next step, a button or link.
 * - `layout`: `stacked` (default) centres everything in a well-sized block, for
 *   a whole panel or table; `inline` is one row, for a card that is merely
 *   empty for now.
 *
 * ## Accessibility
 *
 * The icon is decorative (`aria-hidden`); the words carry the state. The
 * component sets no live-region role, because an empty state is usually what
 * the page *is*, not news. When it replaces content in response to the user
 * (a filter that matched nothing), put `role="status"` on the host.
 *
 * @example
 * ```html
 * <lib-empty-state icon="storefront" heading="No payees yet"
 *     body="Payees appear as you add transactions.">
 *   <button libBtn libEmptyStateAction (click)="add()">Add a payee</button>
 * </lib-empty-state>
 * ```
 */
@Component({
    selector: 'lib-empty-state',
    standalone: true,
    imports: [LibIconComponent],
    exportAs: 'libEmptyState',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'lib-empty-state',
        '[attr.data-layout]': 'layout()',
    },
    template: `
        <ng-content select="[libEmptyStateArt]" />
        @if (icon(); as name) {
            <lib-icon class="lib-empty-state__icon" [name]="name" />
        }
        <div class="lib-empty-state__text">
            @if (heading(); as text) {
                @switch (headingLevel()) {
                    @case (2) { <h2 class="lib-empty-state__heading">{{ text }}</h2> }
                    @case (3) { <h3 class="lib-empty-state__heading">{{ text }}</h3> }
                    @case (4) { <h4 class="lib-empty-state__heading">{{ text }}</h4> }
                    @case (5) { <h5 class="lib-empty-state__heading">{{ text }}</h5> }
                    @case (6) { <h6 class="lib-empty-state__heading">{{ text }}</h6> }
                    @default { <p class="lib-empty-state__heading">{{ text }}</p> }
                }
            }
            @if (body(); as text) {
                <p class="lib-empty-state__body">{{ text }}</p>
            }
            <ng-content />
        </div>
        <div class="lib-empty-state__actions">
            <ng-content select="[libEmptyStateAction]" />
        </div>
    `,
    styles: `
        .lib-empty-state {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 0.5rem;
            padding: 1.5rem 1rem;
            text-align: center;
            color: var(--ui-on-surface-variant);
        }

        .lib-empty-state__icon {
            flex: 0 0 auto;
            width: 2.5rem;
            height: 2.5rem;
            font-size: 2.5rem;
        }

        .lib-empty-state__text {
            display: flex;
            flex-direction: column;
            gap: 0.25rem;
            min-width: 0;
        }

        .lib-empty-state__heading {
            margin: 0;
            font: var(--ui-body-large, inherit);
            letter-spacing: var(--ui-body-large-tracking, normal);
            color: var(--ui-on-surface);
        }

        .lib-empty-state__body {
            margin: 0;
            font: var(--ui-body-medium, inherit);
            letter-spacing: var(--ui-body-medium-tracking, normal);
        }

        .lib-empty-state__text > :not(.lib-empty-state__heading, .lib-empty-state__body) {
            margin: 0;
        }

        .lib-empty-state__actions {
            display: flex;
            flex-wrap: wrap;
            justify-content: center;
            gap: 0.5rem;
            margin-top: 0.25rem;
        }

        .lib-empty-state__actions:empty {
            display: none;
        }

        .lib-empty-state[data-layout='inline'] {
            flex-direction: row;
            flex-wrap: wrap;
            align-items: center;
            gap: 0.5rem 0.75rem;
            padding: 0;
            text-align: start;
        }

        .lib-empty-state[data-layout='inline'] .lib-empty-state__icon {
            width: 1.25rem;
            height: 1.25rem;
            font-size: 1.25rem;
        }

        .lib-empty-state[data-layout='inline'] .lib-empty-state__text {
            flex: 1 1 14rem;
        }

        .lib-empty-state[data-layout='inline'] .lib-empty-state__actions {
            justify-content: flex-start;
            margin-top: 0;
        }
    `,
})
export class LibEmptyStateComponent {
    /** Decorative icon name. Omit for no icon. */
    readonly icon = input<string>();

    /** The sentence saying the thing is empty. */
    readonly heading = input<string>();

    /**
     * Render `heading` as `<h2>`..`<h6>` instead of a paragraph. Only when the
     * empty state stands where a section heading would otherwise be.
     */
    readonly headingLevel = input<LibEmptyStateHeadingLevel | undefined, number | string | null | undefined>(
        undefined,
        { transform: toHeadingLevel },
    );

    /** A second, quieter line: why it is empty, or what fills it. */
    readonly body = input<string>();

    /** `stacked` (centred block, default) or `inline` (one row). */
    readonly layout = input<LibEmptyStateLayout>('stacked');
}
