import {
    ChangeDetectionStrategy,
    Component,
    Directive,
    TemplateRef,
    ViewEncapsulation,
    contentChild,
    inject,
    input,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import type { LibIconName } from '../lib-icon/icon-sprite.generated';
import { LibLiveDotComponent } from '../lib-live-dot/lib-live-dot.component';

/**
 * How an event went. `neutral` is the resting ink; `good`/`bad` colour the
 * marker only — the label's words must already say succeeded/failed, because
 * colour is never the sole carrier of meaning (WCAG 1.4.1).
 */
export type LibTimelineTone = 'neutral' | 'good' | 'bad';

/** One event on the line. */
export interface LibTimelineEntry {
    /** Stable identity across refreshes — a sequence number or id. */
    readonly id: string | number;
    /**
     * The time, already formatted. "14:02" and "Sep 3" are the consumer's
     * locale decisions, not this component's.
     */
    readonly time: string;
    /** ISO 8601 instant for the `<time>` element's machine-readable face. */
    readonly datetime?: string;
    /** Marker icon. Omitted, the marker is a plain dot. */
    readonly icon?: LibIconName;
    /** What happened, in machine voice: "Run #244 started", "PR #146 merged". */
    readonly label: string;
    /** An optional quieter second line. Anything longer belongs in the slot. */
    readonly detail?: string;
    /**
     * Still happening. The marker becomes a `lib-live-dot` heartbeat and the
     * entry carries `aria-current="step"`. One entry at a time should claim
     * this — a sequence with three "now"s has no now.
     */
    readonly current?: boolean;
    /** How it went. Colours the marker; the label carries it in words. */
    readonly tone?: LibTimelineTone;
}

/** What the detail template receives for each entry. */
export interface LibTimelineDetailContext {
    readonly $implicit: LibTimelineEntry;
}

/**
 * Marks the `<ng-template>` projected into a `lib-timeline` as the detail slot,
 * stamped once per entry with the entry as `$implicit`.
 *
 * @example
 * ```html
 * <lib-timeline label="Ticket #79 journey" [entries]="journey()">
 *     <ng-template libTimelineDetail let-entry>
 *         @if (entry.id === 'pr-146') {
 *             <a href="…">Review the diff</a>
 *         }
 *     </ng-template>
 * </lib-timeline>
 * ```
 */
@Directive({ selector: 'ng-template[libTimelineDetail]', standalone: true })
export class LibTimelineDetailDirective {
    readonly template = inject(TemplateRef<LibTimelineDetailContext>);

    static ngTemplateContextGuard(
        _dir: LibTimelineDetailDirective,
        ctx: unknown,
    ): ctx is LibTimelineDetailContext {
        return true;
    }
}

/**
 * An ordered sequence of events: a vertical rail with one entry per event —
 * time, an icon, a short machine-voice label — exactly the shape
 * `fleet_ticket_event` produces and the console's ticket journey renders by
 * hand today.
 *
 * ## Semantic list markup
 *
 * The rail is an `<ol>` and every event an `<li>`, so a screen reader gets the
 * count and the order for free — "list, 12 items" is the entire pitch, and no
 * stack of divs says it. The in-progress entry additionally carries
 * `aria-current="step"`.
 *
 * ## The current entry borrows the lamp
 *
 * An entry with `current: true` swaps its marker for the `lib-live-dot`
 * heartbeat rather than reimplementing it: same breathing cadence, same
 * `--ui-motion-loops` obedience under reduced motion, and the lamp's label
 * (`currentLabel`, spoken only) tells assistive tech the entry is in progress.
 *
 * ## It renders; it does not virtualise
 *
 * Deliberate, and the opposite of `lib-log-view`'s answer. Virtual scroll
 * needs two things a timeline refuses to give: a fixed row height (the
 * projection slot makes every entry as tall as its content) and its own
 * fixed-height scrolling viewport (a timeline reads in the page's flow, where
 * "scroll the page" is the right gesture). What it costs is DOM size, and the
 * price is small at this scale: a ticket with twenty runs is ordinary, the
 * unit suite renders **500 entries** flat, and the long Storybook story ships
 * 200. A five-figure event stream is not a timeline — that is a log, and
 * `lib-log-view` is next door.
 *
 * ## Text scaling is part of the contract
 *
 * No fixed entry height — `min-height` plus padding, so an enlarged label
 * grows its slot instead of clipping. Sizes are `rem`/`em`, the icons are
 * `em`-sized so they track their line, and the rail geometry is measured in
 * `em` from the marker column itself, so 200% text moves the line *with* the
 * dots rather than out from under them.
 *
 * @example
 * ```html
 * <lib-timeline label="Ticket #79 journey" [entries]="journey()" />
 * ```
 */
@Component({
    selector: 'lib-timeline',
    standalone: true,
    exportAs: 'libTimeline',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [NgTemplateOutlet, LibIconComponent, LibLiveDotComponent],
    template: `
        <ol class="lib-timeline__list" [attr.aria-label]="label()">
            @for (entry of entries(); track entry.id) {
                <li
                    class="lib-timeline__entry"
                    [attr.data-tone]="entry.tone ?? 'neutral'"
                    [attr.data-current]="entry.current ? '' : null"
                    [attr.aria-current]="entry.current ? 'step' : null">
                    <span class="lib-timeline__marker">
                        @if (entry.current) {
                            <lib-live-dot
                                state="nominal"
                                [label]="currentLabel()"
                                [showLabel]="false" />
                        } @else if (entry.icon) {
                            <lib-icon class="lib-timeline__icon" [name]="entry.icon" />
                        } @else {
                            <span class="lib-timeline__dot" aria-hidden="true"></span>
                        }
                    </span>
                    <span class="lib-timeline__body">
                        <span class="lib-timeline__head">
                            <time class="lib-timeline__time" [attr.datetime]="entry.datetime">
                                {{ entry.time }}
                            </time>
                            <span class="lib-timeline__label">{{ entry.label }}</span>
                        </span>
                        @if (entry.detail) {
                            <span class="lib-timeline__detail">{{ entry.detail }}</span>
                        }
                        @if (detailTemplate(); as tpl) {
                            <ng-container
                                [ngTemplateOutlet]="tpl.template"
                                [ngTemplateOutletContext]="{ $implicit: entry }" />
                        }
                    </span>
                </li>
            }
        </ol>
    `,
    styles: `
        lib-timeline {
            display: block;
        }

        .lib-timeline__list {
            list-style: none;
            margin: 0;
            padding: 0;
        }

        .lib-timeline__entry {
            position: relative;
            display: grid;
            grid-template-columns: auto minmax(0, 1fr);
            column-gap: 0.75em;
            /* The one font for the whole entry, so every em below — marker
               box, connector offsets, gaps — shares the text's own basis and
               scales with it. The token line-height is rem-based; 1.5 (em)
               re-ties the line box to the glyphs so the marker maths hold. */
            font: var(--ui-body-medium);
            line-height: 1.5;
            color: var(--ui-on-surface);
            /* No fixed height, ever: the projection slot and an enlarged label
               both grow the entry. The floor keeps a bare one-liner from
               collapsing the rhythm. */
            min-block-size: 2em;
            padding-block-end: 1em;
        }

        .lib-timeline__entry:last-child {
            min-block-size: 0;
            padding-block-end: 0;
        }

        /* The connector: from under this entry's marker to the top of the
           next one. Everything is measured in em from the marker column
           itself, so enlarged text moves the line WITH the dots. Drawn per
           entry (not one border down the list) so it can stop for the last
           entry — a line running past the final event promises more. */
        .lib-timeline__entry::before {
            content: '';
            position: absolute;
            inset-inline-start: calc(0.75em - 1px);
            inset-block-start: 1.75em;
            inset-block-end: 0.25em;
            inline-size: 2px;
            border-radius: 999px;
            background: var(--ui-outline-variant);
        }

        .lib-timeline__entry:last-child::before {
            display: none;
        }

        /* The marker column: as wide as the connector geometry assumes
           (1.5em, centre at 0.75em) and as tall as the head's first line
           (1.5em line-height), so the dot sits beside the text that names
           its event at any text size. */
        .lib-timeline__marker {
            display: flex;
            align-items: center;
            justify-content: center;
            inline-size: 1.5em;
            block-size: 1.5em;
            color: var(--ui-on-surface-variant);
        }

        .lib-timeline__entry[data-tone='good'] .lib-timeline__marker {
            color: var(--ui-success, var(--ui-primary));
        }

        .lib-timeline__entry[data-tone='bad'] .lib-timeline__marker {
            color: var(--ui-error);
        }

        .lib-timeline__dot {
            inline-size: 0.5em;
            block-size: 0.5em;
            border-radius: 50%;
            background: currentColor;
        }

        /* Track the line, not the 24px icon default. */
        lib-icon.lib-timeline__icon {
            font-size: 1.125em;
        }

        .lib-timeline__body {
            display: flex;
            flex-direction: column;
            gap: 0.125em;
        }

        .lib-timeline__head {
            display: flex;
            align-items: baseline;
            column-gap: 0.75em;
            /* Wrap instead of clip when the reader enlarges their text. */
            flex-wrap: wrap;
        }

        .lib-timeline__time {
            font-size: var(--ui-body-small-size, 0.75rem);
            font-variant-numeric: tabular-nums;
            color: var(--ui-on-surface-variant);
            white-space: nowrap;
        }

        .lib-timeline__label {
            font-weight: 500;
        }

        .lib-timeline__detail {
            font-size: var(--ui-body-small-size, 0.75rem);
            color: var(--ui-on-surface-variant);
            overflow-wrap: anywhere;
        }
    `,
})
export class LibTimelineComponent {
    /**
     * The events, oldest first or newest first — the order given is the order
     * told, and this component does not sort. Ordering events is the
     * consumer's claim about its data, not a rendering decision.
     */
    readonly entries = input.required<readonly LibTimelineEntry[]>();

    /**
     * Accessible name of the sequence. Required — a screen reader announcing
     * "list, 12 items" should be able to say 12 items *of what*.
     */
    readonly label = input.required<string>();

    /**
     * What assistive tech hears for the in-progress entry's lamp. Visible
     * status text belongs in the entry's own label or detail.
     */
    readonly currentLabel = input('in progress');

    protected readonly detailTemplate = contentChild(LibTimelineDetailDirective);
}
