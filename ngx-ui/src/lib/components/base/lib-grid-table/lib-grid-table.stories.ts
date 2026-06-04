import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { LibGridTableComponent } from './lib-grid-table.component';
import type { GridTableColumnDef } from './lib-grid-table.types';

/**
 * Accessible virtualized grid table. This story renders a small, fixed dataset
 * with a few columns to prove the catalog mounts the CDK-virtual-scroll grid in
 * a real browser. The grid is `role="grid"` with proper header cells, so it
 * passes the axe gate without any extra wiring.
 */
interface Person {
    id: number;
    name: string;
    role: string;
    location: string;
}

const ROWS: Person[] = [
    { id: 1, name: 'Ada Lovelace', role: 'Engineer', location: 'London' },
    { id: 2, name: 'Alan Turing', role: 'Mathematician', location: 'Manchester' },
    { id: 3, name: 'Grace Hopper', role: 'Admiral', location: 'New York' },
    { id: 4, name: 'Katherine Johnson', role: 'Mathematician', location: 'Virginia' },
    { id: 5, name: 'Dennis Ritchie', role: 'Engineer', location: 'New Jersey' },
];

const COLUMNS: GridTableColumnDef<Person>[] = [
    { id: 'name', header: 'Name', sortable: true, valueAccessor: (r) => r.name },
    { id: 'role', header: 'Role', valueAccessor: (r) => r.role },
    { id: 'location', header: 'Location', valueAccessor: (r) => r.location },
];

const rowKey = (row: Person) => row.id;

const meta: Meta<LibGridTableComponent<Person>> = {
    title: 'Base/Grid Table',
    component: LibGridTableComponent,
    tags: ['autodocs'],
    decorators: [moduleMetadata({ imports: [LibGridTableComponent] })],
    argTypes: {
        selectionMode: {
            control: 'inline-radio',
            options: ['none', 'single', 'multi'],
            description: 'Row selection mode',
        },
        loading: { control: 'boolean' },
        viewportHeight: { control: 'text' },
        ariaLabel: { control: 'text' },
    },
    args: {
        dataSource: ROWS,
        columns: COLUMNS,
        rowKey,
        selectionMode: 'single',
        loading: false,
        viewportHeight: '260px',
        ariaLabel: 'People',
    },
    render: (args) => ({
        props: { ...args, rowKey },
        template: `
            <div style="width: 520px;">
                <lib-grid-table
                    [dataSource]="dataSource"
                    [columns]="columns"
                    [rowKey]="rowKey"
                    [selectionMode]="selectionMode"
                    [loading]="loading"
                    [viewportHeight]="viewportHeight"
                    [ariaLabel]="ariaLabel" />
            </div>
        `,
    }),
};

export default meta;
type Story = StoryObj<LibGridTableComponent<Person>>;

export const Default: Story = {};
export const MultiSelect: Story = { args: { selectionMode: 'multi' } };
