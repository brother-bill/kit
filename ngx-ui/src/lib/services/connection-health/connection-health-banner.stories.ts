import type { Meta, StoryObj } from '@storybook/angular';
import { applicationConfig, moduleMetadata } from '@storybook/angular';
import { signal } from '@angular/core';
import { ApiAvailabilityService, ConnectionHealthService } from '@singularity/ngx-utils';
import type { ApiAvailabilityState, ConnectionHealthState } from '@singularity/ngx-utils';
import { LibConnectionHealthBannerComponent } from './connection-health-banner.component';

interface BannerArgs {
    availability: ApiAvailabilityState;
    health: ConnectionHealthState;
    statusHint: string | null;
    look: 'alert' | 'game';
    dismissible: boolean;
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
 * `look="game"` draws `lib-game-notice` instead, for a game page that sets
 * no `--ui-*` palette, font or text color of its own; `dismissible` adds a
 * dismiss button, and a dismissed notice comes back when the state changes.
 *
 * VRT is off: every pixel here is `lib-alert-banner`'s or `lib-game-notice`'s,
 * whose own stories carry the baselines, and the banner is `position: fixed`, so a capture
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
        look: { control: 'inline-radio', options: ['alert', 'game'] },
        dismissible: { control: 'boolean' },
    },
    args: { availability: 'available', health: 'slow', statusHint: null, look: 'alert', dismissible: false },
    render: args => ({
        props: args,
        template: `<lib-connection-health-banner [look]="look" [dismissible]="dismissible" [statusHint]="statusHint" />`,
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
export const GameLook: Story = { args: { health: 'unreachable', look: 'game', dismissible: true } };
