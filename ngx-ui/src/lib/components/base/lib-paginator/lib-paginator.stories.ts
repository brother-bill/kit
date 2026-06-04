import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibPaginatorComponent } from './lib-paginator.component';

/**
 * `lib-paginator` is a page-size select + range label + prev/next nav, grouped in
 * a `role="group"`. The icon-only nav buttons carry `aria-label`s
 * (`previousPageLabel`/`nextPageLabel`) and disable at the range ends; the page
 * size uses a native `<select>` for free keyboard + AT support.
 */
const meta: Meta<LibPaginatorComponent> = {
    title: 'Base/Paginator',
    component: LibPaginatorComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibPaginatorComponent] })],
    argTypes: {
        // Public input aliases are `pageSize`/`pageIndex`; the class properties are
        // `pageSizeInput`/`pageIndexInput`.
        length: { control: 'number', description: 'Total number of items' },
        pageSizeInput: { control: 'number' },
        pageIndexInput: { control: 'number' },
        pageSizeOptions: { control: 'object' },
    },
    args: {
        length: 235,
        pageSizeInput: 50,
        pageIndexInput: 0,
        pageSizeOptions: [25, 50, 100],
    },
    render: (args) => ({
        props: args,
        template: `
            <lib-paginator
                [length]="length"
                [pageSize]="pageSizeInput"
                [pageIndex]="pageIndexInput"
                [pageSizeOptions]="pageSizeOptions"
                aria-label="Transactions pagination" />
        `,
    }),
};

export default meta;
type Story = StoryObj<LibPaginatorComponent>;

export const Default: Story = {};

export const MiddlePage: Story = { args: { pageIndexInput: 2 } };

export const SinglePageSize: Story = {
    args: { pageSizeOptions: [], length: 12, pageSizeInput: 50 },
};
