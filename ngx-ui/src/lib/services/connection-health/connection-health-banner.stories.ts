import type { Meta, StoryObj } from '@storybook/angular';
import { applicationConfig, moduleMetadata } from '@storybook/angular';
import { signal } from '@angular/core';
import { ApiAvailabilityService } from '../api-availability/api-availability.service';
import type { ApiAvailabilityState } from '../api-availability/api-availability.service';
import { ConnectionHealthService } from './connection-health.service';
import type { ConnectionHealthState } from './connection-health';
import { LibConnectionHealthBannerComponent } from './connection-health-banner.component';

interface BannerArgs {
    availability: ApiAvailabilityState;
    health: ConnectionHealthState;
    statusHint: string | null;
}

/** What each story shows; the decorator below writes them per story. */
const availabilityState = signal<ApiAvailabilityState>('available');
const healthState = signal<ConnectionHealthState>('slow');

/**
 * `lib-connection-health-banner` — the app-wide "your connection is slow /
 * the servers cannot be reached / you are offline" notice. The two services
 * it reads are stubbed here so each state can be shown on its own; in an
 * app they come from `provideApiAvailability` and `provideConnectionHealth`.
 *
 * VRT is off: every pixel here is `lib-alert-banner`'s, whose own stories
 * carry the baselines, and the banner is `position: fixed`, so a capture
 * would be of an empty story root.
 */
const meta: Meta<BannerArgs> = {
    title: 'Services/Connection Health Banner',
    tags: ['autodocs'],
    parameters: { vrt: { disable: true } },
    argTypes: {
        availability: { control: 'inline-radio', options: ['available', 'checking', 'offline', 'outage'] },
        health: { control: 'inline-radio', options: ['ok', 'slow', 'unreachable'] },
        statusHint: { control: 'text' },
    },
    args: { availability: 'available', health: 'slow', statusHint: null },
    render: args => ({
        props: args,
        template: `<lib-connection-health-banner [statusHint]="statusHint" />`,
    }),
    decorators: [
        moduleMetadata({ imports: [LibConnectionHealthBannerComponent] }),
        (story, context) => {
            availabilityState.set(context.args.availability);
            healthState.set(context.args.health);
            return story();
        },
        applicationConfig({
            providers: [
                { provide: ApiAvailabilityService, useValue: { state: availabilityState } },
                {
                    provide: ConnectionHealthService,
                    useValue: { state: healthState, statusUrl: '/status.html' },
                },
            ],
        }),
    ],
};

export default meta;
type Story = StoryObj<BannerArgs>;

export const Slow: Story = {};
export const Unreachable: Story = { args: { health: 'unreachable' } };
export const Offline: Story = { args: { availability: 'offline', health: 'ok' } };
export const WithPadHint: Story = { args: { health: 'unreachable', statusHint: 'Y' } };
