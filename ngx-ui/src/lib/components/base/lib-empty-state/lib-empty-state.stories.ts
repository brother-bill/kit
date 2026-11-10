import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibEmptyStateComponent } from './lib-empty-state.component';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';

/**
 * `lib-empty-state` is what a list, card or panel shows when it has nothing in
 * it: a decorative icon, a `heading` sentence, an optional `body` line and an
 * `[libEmptyStateAction]` slot. `headingLevel` renders the heading as `<h2>`
 * to `<h6>` when it stands in for a section heading. `layout="inline"` is the
 * one-row form for a card that is merely empty for now. It sets no live
 * region; add `role="status"` on the host when it replaces content in
 * response to the user (a filter that matched nothing).
 */
const meta: Meta<LibEmptyStateComponent> = {
    title: 'Base/Empty State',
    component: LibEmptyStateComponent,
    decorators: [moduleMetadata({ imports: [LibEmptyStateComponent, LibBtnDirective] })],
    tags: ['autodocs'],
    parameters: {
        // No baseline yet: baselines are cut in the VRT container
        // (scripts/vrt-in-container.sh), which this change was not made in.
        vrt: { disable: true },
    },
    argTypes: {
        layout: { control: 'inline-radio', options: ['stacked', 'inline'] },
        headingLevel: { control: 'select', options: [undefined, 2, 3, 4, 5, 6] },
    },
    args: {
        icon: 'storefront',
        heading: 'No payees yet',
        body: 'Payees appear as you add transactions.',
        layout: 'stacked',
    },
    render: (args) => ({
        props: args,
        template: `
            <lib-empty-state [icon]="icon" [heading]="heading" [body]="body" [headingLevel]="headingLevel" [layout]="layout">
                <button libBtn appearance="tonal" libEmptyStateAction type="button">Add a payee</button>
            </lib-empty-state>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibEmptyStateComponent>;

export const Stacked: Story = {};

export const Inline: Story = {
    args: { layout: 'inline', icon: 'category', heading: 'No spending this month.', body: undefined },
};
