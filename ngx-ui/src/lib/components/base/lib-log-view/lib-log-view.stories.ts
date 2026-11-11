import type { Meta, StoryObj } from '@storybook/angular';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { LibLogViewComponent, type LibLogLine } from './lib-log-view.component';

/**
 * A virtualized, tail-following log surface. Only the visible window is in the
 * DOM, so a five-figure line count costs what a screen of text costs. Pinned
 * to the bottom by default; scrolling up detaches and holds your place while
 * output keeps arriving; "Jump to latest" (or scrolling back down, or pressing
 * End with the log focused) reattaches.
 *
 * It renders in the system mono stack — deliberately not the brand mono, so a
 * 200-column line appears in the reader's own terminal font. Long lines scroll
 * horizontally *inside* the component; the page never scrolls sideways.
 *
 * ## Live-region policy — what a screen-reader user actually hears
 *
 * The log is `role="log"` with `aria-live="off"`, which overrides the role's
 * implicit polite live-ness on purpose: announcing a stream that prints
 * thousands of lines would render a screen reader unusable for the duration
 * of a job. While a job runs, a screen-reader user hears **nothing they did
 * not ask for**. The only announcements — via a separate `role="status"`
 * region — are the outcomes of their own actions: "Following paused",
 * "Following live output", "Copied N lines". The running line count is plain
 * toolbar text, readable on demand.
 *
 * The honest trade-off of virtualization: only the rendered window exists in
 * the DOM, so browsing with a virtual cursor covers roughly a screenful
 * around the scroll position. "Copy all" is the reliable path to the complete
 * log — it copies from data, not from the DOM.
 *
 * ## Copying without the numbers
 *
 * Line numbers are CSS generated content, so native drag-selection can never
 * pick them up. For ranges longer than the rendered window, type a from/to
 * pair in the toolbar (or click a line to anchor and shift-click to extend)
 * and Copy writes that slice to the clipboard as plain text.
 */
const meta: Meta<LibLogViewComponent> = {
    title: 'Instrument/Log view',
    component: LibLogViewComponent,
    tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<LibLogViewComponent>;

/**
 * Deterministic pseudo-log: stories are screenshotted by the VRT gate, so the
 * "random" content has to be identical on every render.
 */
function jobLog(total: number): LibLogLine[] {
    let seed = 42;
    const rand = () => {
        seed = (seed * 1664525 + 1013904223) % 2 ** 32;
        return seed / 2 ** 32;
    };
    const files = ['admin-fleet.component.ts', 'fleet.service.ts', 'job.entity.ts', 'runner.ts'];
    const lines: LibLogLine[] = [
        { id: 0, text: '[runner] job #244 accepted on temple-of-taha-wsl', tone: 'muted' },
        { id: 1, text: '[runner] worktree fleet/job-244 cut from develop', tone: 'muted' },
    ];
    for (let i = lines.length; i < total; i++) {
        const roll = rand();
        if (roll < 0.06) {
            lines.push({ id: i, text: `[turn ${lines.length}] assistant → tools`, tone: 'accent' });
        } else if (roll < 0.1) {
            lines.push({
                id: i,
                text: `warning: unused identifier in ${files[Math.floor(rand() * files.length)]}`,
                tone: 'error',
            });
        } else if (roll < 0.14) {
            lines.push({ id: i, text: `[runner] heartbeat ok, turn budget ${total - i}`, tone: 'muted' });
        } else if (roll < 0.17) {
            lines.push({
                id: i,
                text:
                    `$ pnpm exec tsc --noEmit -p tsconfig.spec.json ` +
                    `--incremental --tsBuildInfoFile .angular/cache/tsbuildinfo/spec ` +
                    `--pretty false --skipLibCheck true # a deliberately 200-column command line ` +
                    `to prove horizontal scroll stays inside the component`,
            });
        } else {
            lines.push({
                id: i,
                text: `  ✓ ${files[Math.floor(rand() * files.length)]} (${Math.floor(rand() * 900) + 12}ms)`,
            });
        }
    }
    return lines;
}

/**
 * A finished job's log at rest. The view starts pinned to the tail — this
 * story renders scrolled to the bottom, exactly as a stream would leave it.
 */
export const JobLog: Story = {
    args: { lines: jobLog(120), label: 'Job #244 log' },
};

/**
 * With the optional gutter. The numbers are generated content: select and
 * copy any range by hand and you get plain text without them. Clicking a line
 * anchors a range, shift-click extends it, and the from/to fields in the
 * toolbar are the keyboard path to the same thing.
 */
export const WithLineNumbers: Story = {
    args: { lines: jobLog(120), label: 'Job #244 log', lineNumbers: true },
};

/**
 * Ten thousand lines — beyond the worst measured job (#244 ran 158 turns) —
 * to prove the DOM stays a screenful deep. Scroll freely: the row count in
 * the DOM never grows with the log.
 */
export const TenThousandLines: Story = {
    args: { lines: jobLog(10_000), label: 'Stress log', lineNumbers: true },
};

/** Before the first byte arrives. */
export const Empty: Story = {
    args: { lines: [], label: 'Job #245 log' },
};

@Component({
    selector: 'lib-story-streaming-log',
    standalone: true,
    imports: [LibLogViewComponent],
    template: `
        <p style="font: var(--ui-body-small); margin: 0 0 0.5rem;">
            <button type="button" (click)="toggle()">
                {{ streaming() ? 'Stop streaming' : 'Start streaming' }}
            </button>
            — then scroll up mid-stream to detach, and watch the "Jump to latest" chip count what
            you are missing.
        </p>
        <lib-log-view [lines]="lines()" label="Streaming job log" lineNumbers />
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
class StreamingLogStory {
    readonly lines = signal<LibLogLine[]>(jobLog(20));
    readonly streaming = signal(false);
    private timer: ReturnType<typeof setInterval> | null = null;

    toggle(): void {
        if (this.timer !== null) {
            clearInterval(this.timer);
            this.timer = null;
            this.streaming.set(false);
            return;
        }
        this.timer = setInterval(() => {
            this.lines.update(lines => [
                ...lines,
                ...jobLog(3).map((l, i) => ({ ...l, id: lines.length + i })),
            ]);
        }, 400);
        this.streaming.set(true);
    }
}

/**
 * The live case: press Start and the log appends a small batch every 400ms
 * over SSE-like cadence. While following, each batch re-pins the tail;
 * scrolling up holds your place. The stream is started by hand so the story
 * is static under the axe/VRT gate — timers and screenshots don't mix.
 */
export const Streaming: Story = {
    render: () => ({
        template: `<lib-story-streaming-log />`,
        moduleMetadata: { imports: [StreamingLogStory] },
    }),
};

/**
 * The operator's phone, 390px wide. The toolbar wraps, the gutter stays
 * pinned, and a 200-column line scrolls inside the component — the page
 * itself never gains a horizontal scrollbar.
 */
export const Phone: Story = {
    render: () => ({
        template: `
            <div style="inline-size: 390px; max-inline-size: 100%;">
                <lib-log-view
                    [lines]="lines"
                    label="Job #244 log"
                    lineNumbers
                    style="--lib-log-view-height: 30rem" />
            </div>
        `,
        props: { lines: jobLog(400) },
        moduleMetadata: { imports: [LibLogViewComponent] },
    }),
};
