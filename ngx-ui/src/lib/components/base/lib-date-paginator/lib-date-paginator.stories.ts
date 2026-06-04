import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import {
    LibDatePaginatorComponent,
} from './lib-date-paginator.component';
import type { DateRangeValue } from '../lib-date-range-select/lib-date-range-select-panel.component';

/**
 * YNAB-style month paginator: prev/next arrows plus a clickable month label that
 * opens a calendar panel. Binds a two-way `DateRangeValue`. Arrow nav is enabled
 * only in single-month mode. Built-in `aria-label`s are supplied via translation
 * keys, so the icon-only nav buttons stay accessible.
 */
const meta: Meta<LibDatePaginatorComponent> = {
    title: 'Base/Date Paginator',
    component: LibDatePaginatorComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibDatePaginatorComponent] })],
    argTypes: {
        value: { control: 'object', description: 'Two-way DateRangeValue' },
    },
    render: (args) => ({
        props: args,
        template: `<lib-date-paginator [value]="value" />`,
    }),
};

export default meta;
type Story = StoryObj<LibDatePaginatorComponent>;

const juneRange: DateRangeValue = {
    preset: null,
    start: new Date(2026, 5, 1),
    end: new Date(2026, 5, 30),
};

const last30Days: DateRangeValue = {
    preset: 'last30days',
    start: new Date(2026, 4, 5),
    end: new Date(2026, 5, 3),
};

export const SingleMonth: Story = { args: { value: juneRange } };

export const AllTime: Story = { args: { value: null } };

export const PresetRange: Story = { args: { value: last30Days } };
