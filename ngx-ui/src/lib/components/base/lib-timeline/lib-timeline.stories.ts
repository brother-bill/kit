import type { Meta, StoryObj } from '@storybook/angular';
import {
    LibTimelineComponent,
    LibTimelineDetailDirective,
    type LibTimelineEntry,
} from './lib-timeline.component';

/**
 * An ordered sequence of events on a vertical rail — the shape
 * `fleet_ticket_event` produces and the console's ticket journey renders by
 * hand today. It is a real `<ol>`, so a screen reader gets the count and the
 * order for free; the in-progress entry borrows the `lib-live-dot` heartbeat
 * and carries `aria-current="step"`.
 *
 * It renders; it does not virtualise. The projection slot makes entries
 * arbitrary heights and a timeline reads in the page's flow, both of which
 * are the opposite of what virtual scroll needs — and the unit suite renders
 * 500 entries flat. A five-figure event stream is a log: use `lib-log-view`.
 *
 * Tone colours the marker only; the label's words must already say
 * succeeded/failed, because colour is never the sole carrier (WCAG 1.4.1).
 */
const meta: Meta<LibTimelineComponent> = {
    title: 'Instrument/Timeline',
    component: LibTimelineComponent,
    tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<LibTimelineComponent>;

/** A ticket's journey, as the console assembles it today. */
const JOURNEY: LibTimelineEntry[] = [
    {
        id: 'created',
        time: 'Sep 3, 09:12',
        datetime: '2026-09-03T09:12:00Z',
        icon: 'assignment',
        label: 'Ticket filed',
        detail: 'epic: instrument kit',
    },
    {
        id: 'job-244',
        time: 'Sep 3, 14:02',
        datetime: '2026-09-03T14:02:00Z',
        icon: 'play_arrow',
        label: 'Run #244 on temple-of-taha-wsl',
        detail: 'succeeded · 88 turns · $4.12',
        tone: 'good',
    },
    {
        id: 'job-251',
        time: 'Sep 4, 08:11',
        datetime: '2026-09-04T08:11:00Z',
        icon: 'error',
        label: 'Run #251 failed',
        detail: 'typecheck red on tsconfig.spec.json',
        tone: 'bad',
    },
    {
        id: 'pr-146',
        time: 'Sep 4, 16:40',
        datetime: '2026-09-04T16:40:00Z',
        icon: 'merge',
        label: 'PR #146 merged',
        detail: 'fix: the // comment breaking the Storybook build',
        tone: 'good',
    },
    {
        id: 'deploy',
        time: 'Sep 5, 07:30',
        datetime: '2026-09-05T07:30:00Z',
        icon: 'cloud_upload',
        label: 'client-time deployed',
        detail: 'a5600c6',
        tone: 'good',
    },
];

export const TicketJourney: Story = {
    args: { entries: JOURNEY, label: 'Ticket #79 journey' },
};

/**
 * An entry still happening: the marker becomes the `lib-live-dot` heartbeat
 * (same cadence, same reduced-motion obedience) and assistive tech hears
 * "in progress" plus `aria-current="step"`. Excluded from VRT — the lamp
 * breathes, and a mid-animation frame is noise.
 */
export const InProgress: Story = {
    parameters: { vrt: { disable: true } },
    args: {
        entries: [
            ...JOURNEY.slice(0, 2),
            {
                id: 'job-258',
                time: 'Sep 5, 11:03',
                datetime: '2026-09-05T11:03:00Z',
                label: 'Run #258 running on brobot-mc1',
                detail: 'turn 34 · $2.90 so far',
                current: true,
            },
        ],
        label: 'Ticket #79 journey',
    },
};

/**
 * The projection slot: one `ng-template` stamped per entry with the entry as
 * `$implicit`, for anything longer than a detail line.
 */
export const WithProjectedDetail: Story = {
    render: () => ({
        template: `
            <lib-timeline [entries]="entries" label="Ticket #79 journey">
                <ng-template libTimelineDetail let-entry>
                    @if (entry.id === 'job-251') {
                        <div style="margin-block-start: 0.375rem; padding: 0.5rem 0.75rem; border: 1px solid var(--ui-outline-variant); border-radius: 8px; font: var(--ui-body-small); color: var(--ui-on-surface-variant);">
                            error TS2304: Cannot find name 'AdminAuditInterceptor'.<br />
                            The spec module was never told about the new constructor dependency.
                        </div>
                    }
                </ng-template>
            </lib-timeline>
        `,
        props: { entries: JOURNEY },
        moduleMetadata: { imports: [LibTimelineComponent, LibTimelineDetailDirective] },
    }),
};

/**
 * Deterministic long journey: stories are screenshotted by the VRT gate, so
 * the "random" content has to be identical on every render.
 */
function longJourney(total: number): LibTimelineEntry[] {
    let seed = 7;
    const rand = () => {
        seed = (seed * 1664525 + 1013904223) % 2 ** 32;
        return seed / 2 ** 32;
    };
    const machines = ['temple-of-taha-wsl', 'brobot-mc1', 'temple-of-taha-win'];
    const entries: LibTimelineEntry[] = [];
    for (let i = 0; i < total; i++) {
        const minute = String(i % 60).padStart(2, '0');
        const hour = String(8 + Math.floor(i / 60)).padStart(2, '0');
        const roll = rand();
        if (roll < 0.12) {
            entries.push({
                id: i,
                time: `${hour}:${minute}`,
                icon: 'error',
                label: `Run #${200 + i} failed`,
                detail: 'lint red — unused identifier',
                tone: 'bad',
            });
        } else if (roll < 0.2) {
            entries.push({
                id: i,
                time: `${hour}:${minute}`,
                icon: 'merge',
                label: `PR #${100 + i} merged`,
                tone: 'good',
            });
        } else {
            entries.push({
                id: i,
                time: `${hour}:${minute}`,
                icon: 'play_arrow',
                label: `Run #${200 + i} on ${machines[Math.floor(rand() * machines.length)]}`,
                detail: `succeeded · ${Math.floor(rand() * 140) + 8} turns`,
                tone: 'good',
            });
        }
    }
    return entries;
}

/**
 * Two hundred events — ten times the "ticket with twenty runs" the component
 * calls ordinary — rendered flat, no virtualisation. The panel scrolls here
 * because a story needs an edge; in an app the page's own scroll is the right
 * gesture. The unit suite pushes the same rendering to 500.
 */
export const LongTimeline: Story = {
    parameters: { playGate: true },
    render: () => ({
        template: `
            <style>
                .story-long-timeline:focus-visible {
                    outline: 2px solid var(--ui-primary);
                    outline-offset: 2px;
                }
            </style>
            <div class="story-long-timeline" role="region" aria-label="Scrollable ticket journey" tabindex="0" style="max-block-size: 32rem; overflow: auto; padding: 1rem; border: 1px solid var(--ui-outline-variant); border-radius: 8px;">
                <lib-timeline [entries]="entries" label="A very long ticket journey" />
            </div>
        `,
        props: { entries: longJourney(200) },
        moduleMetadata: { imports: [LibTimelineComponent] },
    }),
    play: async ({ canvasElement }) => {
        const { expect, within, waitFor } = await import('storybook/test');
        const region = within(canvasElement).getByRole('region', {
            name: 'Scrollable ticket journey',
        });
        // Native scrolling needs trusted browser input: userEvent.keyboard
        // dispatches synthetic events whose default action cannot scroll.
        // The test runner supplies this bridge using page.keyboard.press.
        const pressKey = (window as Window & {
            __ngxUiKeyboardPress?: (key: string) => Promise<void>;
        }).__ngxUiKeyboardPress;
        if (!pressKey) {
            throw new Error('LongTimeline requires the test runner native keyboard bridge (__ngxUiKeyboardPress).');
        }

        region.focus({ preventScroll: true });
        await expect(region).toHaveFocus();
        await expect(region.scrollHeight).toBeGreaterThan(region.clientHeight);
        await expect(within(region).getByRole('list')).toHaveAccessibleName('A very long ticket journey');
        await expect(within(region).getAllByRole('listitem')).toHaveLength(200);

        const start = region.scrollTop;
        await pressKey('PageDown');
        await waitFor(() => expect(region.scrollTop).toBeGreaterThan(start));
        await expect(region).toHaveFocus();
        await expect(region.matches(':focus-visible')).toBe(true);
        await expect(getComputedStyle(region).outlineStyle).toBe('solid');
        await expect(parseFloat(getComputedStyle(region).outlineWidth)).toBeGreaterThanOrEqual(2);

        // Restore the resting view with native input before the VRT capture.
        await pressKey('Home');
        await waitFor(() => expect(region.scrollTop).toBe(0));
        await pressKey('Tab');
        await expect(region).not.toHaveFocus();
    },
};

/**
 * The operator's phone, 390px wide. The head wraps instead of clipping and
 * long details break rather than widening the page.
 */
export const Phone: Story = {
    render: () => ({
        template: `
            <div style="inline-size: 390px; max-inline-size: 100%; padding: 1rem; background: var(--ui-surface-container); border-radius: var(--radius-lg);">
                <lib-timeline [entries]="entries" label="Ticket #79 journey" />
            </div>
        `,
        props: { entries: JOURNEY },
        moduleMetadata: { imports: [LibTimelineComponent] },
    }),
};

/**
 * The ten-second check from responsive.md: root font size at 24px, phone
 * width. Every measurement on the rail is in em from the entry's own text,
 * so the connectors stay attached to their dots as everything grows.
 * Excluded from the docs page because `rootFontSize` acts on the document
 * root, which docs-page stories share.
 */
export const EnlargedRootFont: Story = {
    parameters: { rootFontSize: '24px', docs: { disable: true } },
    render: () => ({
        template: `
            <div style="inline-size: 390px; max-inline-size: 100%;">
                <lib-timeline [entries]="entries" label="Ticket #79 journey" />
            </div>
        `,
        props: { entries: JOURNEY },
        moduleMetadata: { imports: [LibTimelineComponent] },
    }),
};
