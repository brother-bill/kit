import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';
import { LibPillTreePanelComponent } from './lib-pill-tree-panel.component';
import type { PillTreeNode } from './lib-pill-tree.types';

class FakeLoader {
    getTranslation() {
        return of({});
    }
}

/**
 * The transactions view's account tree (#1155 item 4a): financial connections
 * as parents, their accounts as leaves. A connection's value is not an account
 * key, so the consumer must never be left holding one on its own.
 *
 * Collapsed, as the view builds them: a click on a parent row both toggles its
 * selection and expands it (Aria tree), which is how its accounts come into view.
 */
const accounts: PillTreeNode[] = [
    {
        value: 'item-1',
        label: 'Bank',
        children: [
            { value: 'acc-1', label: 'Checking' },
            { value: 'acc-2', label: 'Savings' },
        ],
    },
    { value: 'custom', label: 'Custom', children: [{ value: '42', label: 'Cash' }] },
];

/** Bound the way the transactions view binds it: one-way in, `(valueChange)` out. */
@Component({
    standalone: true,
    imports: [LibPillTreePanelComponent],
    template: `
        <button #t>Accounts</button>
        <lib-pill-tree-panel
            [options]="options"
            [value]="selected()"
            (valueChange)="onChange($event)"
            label="Accounts"
            [triggerElement]="t" />
    `,
})
class AccountsHostComponent {
    options = accounts;
    selected = signal<string[]>([]);
    emitted: string[][] = [];
    onChange(value: string[]) {
        this.emitted.push(value);
        this.selected.set(value);
    }
}

/** Let the overlay's one-frame-deferred initial focus run (rAF is a timer in test-setup). */
const nextFrame = () => new Promise<void>(resolve => setTimeout(resolve, 0));

async function openAccounts(): Promise<{
    fixture: ComponentFixture<AccountsHostComponent>;
    host: AccountsHostComponent;
    panel: LibPillTreePanelComponent;
    click: (value: string) => Promise<void>;
}> {
    TestBed.configureTestingModule({
        imports: [
            AccountsHostComponent,
            TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
        ],
    });
    const fixture = TestBed.createComponent(AccountsHostComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    const panel = fixture.debugElement.query(({ name }) => name === 'lib-pill-tree-panel')
        .componentInstance as LibPillTreePanelComponent;
    panel.openPopup();
    fixture.detectChanges();
    await nextFrame();
    await fixture.whenStable();

    /** A pointer toggle on one row, as the user makes it. */
    const click = async (value: string) => {
        const row = document.querySelector<HTMLElement>(`.tree-item[data-value="${value}"]`);
        expect(row, `row ${value}`).not.toBeNull();
        row!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
        fixture.detectChanges();
        await fixture.whenStable();
        // An expanded group's rows render a pass after their parent registers.
        fixture.detectChanges();
        await fixture.whenStable();
    };
    return { fixture, host: fixture.componentInstance, panel, click };
}

describe('LibPillTreePanelComponent cascade', () => {
    it('checking a parent checks its children', async () => {
        const { host, click } = await openAccounts();

        await click('item-1');

        expect(host.emitted.at(-1)).toEqual(['item-1', 'acc-1', 'acc-2']);
        const parent = document.querySelector('.tree-item[data-value="item-1"]')!;
        expect(parent.getAttribute('aria-selected')).toBe('true');
        expect(parent.querySelector(':scope > .tree-row .tree-selection-indicator.is-checked')).not.toBeNull();
    });

    it('unchecking a child unchecks its parent, keeping the other children', async () => {
        const { host, panel, click } = await openAccounts();
        await click('item-1');

        await click('acc-1');

        expect(host.emitted.at(-1)).toEqual(['acc-2']);
        expect(panel.value()).toEqual(['acc-2']);
        const parent = document.querySelector('.tree-item[data-value="item-1"]')!;
        expect(parent.getAttribute('aria-selected')).toBe('false');
        expect(parent.querySelector(':scope > .tree-row .tree-selection-indicator.is-indeterminate .tree-selection-dash')).not.toBeNull();
        expect(parent.querySelector(':scope > .tree-row .tree-selection-indicator.is-checked')).toBeNull();
    });

    it('unchecking every child of a checked parent leaves nothing selected (#1155 4a)', async () => {
        const { host, panel, click } = await openAccounts();
        await click('item-1');

        await click('acc-1');
        await click('acc-2');

        // Before the fix: ['item-1'] — the trigger read "Accounts" (it counts
        // leaves) while the page filtered by a connection id.
        expect(host.emitted.at(-1)).toEqual([]);
        expect(panel.value()).toEqual([]);
        expect(panel.displayValue()).toBe('Accounts');
    });

    it('unchecking the only child of a checked parent leaves nothing selected', async () => {
        const { host, click } = await openAccounts();
        await click('custom');
        expect(host.emitted.at(-1)).toEqual(['custom', '42']);

        await click('42');

        expect(host.emitted.at(-1)).toEqual([]);
    });

    it('unchecking a parent unchecks its children', async () => {
        const { host, click } = await openAccounts();
        await click('item-1');
        expect(document.querySelector('.tree-item[data-value="acc-1"]')).not.toBeNull();

        await click('item-1');

        expect(host.emitted.at(-1)).toEqual([]);
    });

    it('a reset from outside (a chip ×, Clear all) empties the panel and emits nothing back', async () => {
        const { fixture, host, panel, click } = await openAccounts();
        await click('item-1');
        const emissions = host.emitted.length;

        host.selected.set([]);
        fixture.detectChanges();
        await fixture.whenStable();

        expect(panel.value()).toEqual([]);
        expect(host.emitted.length).toBe(emissions);
        expect(document.querySelectorAll('.tree-item[aria-selected="true"]').length).toBe(0);
    });
});
