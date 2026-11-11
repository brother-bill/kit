import type { Meta, StoryObj } from '@storybook/angular';
import { moduleMetadata } from '@storybook/angular';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { LibObjectCellComponent } from './lib-object-cell.component';
import { LibTreeSelectInlineComponent } from './lib-tree-select-inline.component';
import type { PillTreeNode } from '../lib-pill-tree/lib-pill-tree.types';

const ACCOUNTS: PillTreeNode[] = [
    {
        value: 'chase',
        label: 'Chase',
        children: [
            { value: 'chase-checking', label: 'Chase Total Checking' },
            { value: 'chase-savings', label: 'Chase Premier Savings' },
            { value: 'chase-sapphire', label: 'Chase Sapphire Reserve' },
        ],
    },
    {
        value: 'amex',
        label: 'American Express',
        children: [
            { value: 'amex-gold', label: 'Amex Gold Card' },
            { value: 'amex-plat', label: 'Amex Platinum Card' },
        ],
    },
    {
        value: 'custom',
        label: 'Custom accounts',
        children: [
            { value: 'cash', label: 'Cash on hand' },
            { value: 'venmo', label: 'Venmo balance' },
        ],
    },
];

/**
 * The object cell wired the way tt-budget's transactions table wires it: a
 * searchable `lib-tree-select-inline` projected into the edit panel, inside
 * table rows.
 *
 * This combination is what makes the panel's height chain load-bearing. The
 * panel body, the tree-select host and the tree body must all be flex boxes
 * that can shrink, or a cell near the bottom of the viewport gets a panel
 * whose search box is pushed off-screen and whose option list overflows the
 * footer WITHOUT becoming scrollable — the options past the cut unreachable.
 * Shrink the story's viewport to exercise that.
 */
@Component({
    selector: 'lib-object-cell-tree-harness',
    imports: [LibObjectCellComponent, LibTreeSelectInlineComponent],
    template: `
        <table class="fake-grid">
            <tbody>
                @for (row of rows; track row) {
                    <tr>
                        <td class="account-cell">
                            <lib-object-cell
                                [value]="value()"
                                displayText="Chase Total Checking"
                                label="Account"
                                placeholder="No account"
                                [noPadding]="true"
                                [useBackdrop]="false">
                                <ng-template
                                    #editorTemplate
                                    let-v="value"
                                    let-onValueChange="onValueChange"
                                    let-isOpen="isOpen">
                                    <lib-tree-select-inline
                                        [options]="options"
                                        [value]="v"
                                        (valueChange)="onValueChange($event)"
                                        [searchable]="true"
                                        [leafOnlySelection]="true"
                                        [isOpen]="isOpen"
                                        searchPlaceholder="Search accounts" />
                                </ng-template>
                            </lib-object-cell>
                        </td>
                    </tr>
                }
            </tbody>
        </table>
    `,
    styles: `
        .fake-grid {
            width: 22rem;
            margin: 1rem;
            border-collapse: collapse;
            table-layout: fixed;
        }
        .fake-grid td {
            height: 52px;
            padding: 0;
            border-bottom: 1px solid var(--ui-outline-variant, #ddd);
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
class ObjectCellTreeHarnessComponent {
    protected readonly options = ACCOUNTS;
    protected readonly rows = [1, 2, 3, 4];
    protected readonly value = signal<string | null>('chase-checking');
}

const meta: Meta<ObjectCellTreeHarnessComponent> = {
    title: 'Base/Editable Cell/Object Cell (tree editor)',
    component: ObjectCellTreeHarnessComponent,
    decorators: [moduleMetadata({ imports: [ObjectCellTreeHarnessComponent] })],
};

export default meta;
type Story = StoryObj<ObjectCellTreeHarnessComponent>;

export const InTableRows: Story = {};
