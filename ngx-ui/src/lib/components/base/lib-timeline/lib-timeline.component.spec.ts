import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import {
    LibTimelineComponent,
    LibTimelineDetailDirective,
    type LibTimelineEntry,
} from './lib-timeline.component';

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
        detail: 'succeeded · 88 turns',
        tone: 'good',
    },
    {
        id: 'pr-146',
        time: 'Sep 4, 08:40',
        datetime: '2026-09-04T08:40:00Z',
        icon: 'merge',
        label: 'PR #146 merged',
        tone: 'good',
    },
    {
        id: 'job-258',
        time: 'Sep 5, 11:03',
        datetime: '2026-09-05T11:03:00Z',
        label: 'Run #258 running',
        current: true,
    },
];

@Component({
    standalone: true,
    imports: [LibTimelineComponent],
    template: `<lib-timeline [entries]="entries()" [label]="label()" />`,
})
class HostComponent {
    entries = signal<readonly LibTimelineEntry[]>(JOURNEY);
    label = signal('Ticket #79 journey');
}

describe('LibTimelineComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        return {
            fixture,
            host: fixture.componentInstance,
            list: () => root.querySelector('ol.lib-timeline__list'),
            items: () => Array.from(root.querySelectorAll('li.lib-timeline__entry')),
        };
    };

    it('is a real ordered list — the count and the order come from the markup', () => {
        const { list, items } = setup();
        expect(list()).not.toBeNull();
        expect(list()!.getAttribute('aria-label')).toBe('Ticket #79 journey');
        expect(items()).toHaveLength(4);
        expect(items().every(li => li.parentElement === list())).toBe(true);
    });

    it('renders entries in the order given, never sorting for the consumer', () => {
        const { items } = setup();
        const labels = items().map(li => li.querySelector('.lib-timeline__label')!.textContent);
        expect(labels).toEqual([
            'Ticket filed',
            'Run #244 on temple-of-taha-wsl',
            'PR #146 merged',
            'Run #258 running',
        ]);
    });

    it('gives each event a machine-readable time next to the human one', () => {
        const { items } = setup();
        const time = items()[0].querySelector('time.lib-timeline__time')!;
        expect(time.textContent!.trim()).toBe('Sep 3, 09:12');
        expect(time.getAttribute('datetime')).toBe('2026-09-03T09:12:00Z');
    });

    it('renders the detail line only when the entry carries one', () => {
        const { items } = setup();
        expect(items()[0].querySelector('.lib-timeline__detail')!.textContent).toBe(
            'epic: instrument kit',
        );
        expect(items()[2].querySelector('.lib-timeline__detail')).toBeNull();
    });

    it('marks the event with its icon, or a plain dot when it has none', () => {
        const { items } = setup();
        const icon = items()[1].querySelector('lib-icon.lib-timeline__icon')!;
        expect(icon.getAttribute('data-icon')).toBe('play_arrow');
        expect(items()[1].querySelector('.lib-timeline__dot')).toBeNull();

        expect(items()[3].querySelector('lib-icon')).toBeNull();
    });

    it('carries the tone on the entry, defaulting to neutral', () => {
        const { items } = setup();
        expect(items()[0].getAttribute('data-tone')).toBe('neutral');
        expect(items()[1].getAttribute('data-tone')).toBe('good');
    });

    it('gives the in-progress entry the lib-live-dot treatment and aria-current', () => {
        const { items } = setup();
        const current = items()[3];
        expect(current.getAttribute('aria-current')).toBe('step');
        const lamp = current.querySelector('lib-live-dot')!;
        expect(lamp).not.toBeNull();
        expect(lamp.querySelector('.lib-live-dot__lamp')!.getAttribute('data-state')).toBe(
            'nominal',
        );
        // The lamp's meaning reaches assistive tech in words, not visibly —
        // visible status text belongs in the entry's own label or detail.
        expect(lamp.querySelector('.lib-live-dot__sr')!.textContent).toBe('in progress');
        expect(lamp.querySelector('.lib-live-dot__label')).toBeNull();

        expect(items()[2].getAttribute('aria-current')).toBeNull();
        expect(items()[2].querySelector('lib-live-dot')).toBeNull();
    });

    it('stamps the projected detail template once per entry with the entry in hand', () => {
        @Component({
            standalone: true,
            imports: [LibTimelineComponent, LibTimelineDetailDirective],
            template: `
                <lib-timeline [entries]="entries" label="Ticket #79 journey">
                    <ng-template libTimelineDetail let-entry>
                        <span class="slot">slot for {{ entry.id }}</span>
                    </ng-template>
                </lib-timeline>
            `,
        })
        class SlottedHost {
            readonly entries = JOURNEY;
        }

        TestBed.configureTestingModule({ imports: [SlottedHost] });
        const fixture = TestBed.createComponent(SlottedHost);
        fixture.detectChanges();
        const slots = Array.from(
            (fixture.nativeElement as HTMLElement).querySelectorAll('.slot'),
        ).map(el => el.textContent);
        expect(slots).toEqual([
            'slot for created',
            'slot for job-244',
            'slot for pr-146',
            'slot for job-258',
        ]);
    });

    it('renders 500 entries flat — the documented ceiling for not virtualizing', () => {
        const { fixture, host, items } = setup();
        const many: LibTimelineEntry[] = Array.from({ length: 500 }, (_, i) => ({
            id: i,
            time: `12:${String(i % 60).padStart(2, '0')}`,
            label: `Event ${i}`,
        }));
        host.entries.set(many);
        fixture.detectChanges();
        expect(items()).toHaveLength(500);
        expect(items()[499].querySelector('.lib-timeline__label')!.textContent).toBe('Event 499');
    });
});
