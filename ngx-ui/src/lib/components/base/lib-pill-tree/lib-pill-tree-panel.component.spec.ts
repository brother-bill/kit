import { TestBed } from '@angular/core/testing';
import { Component, signal, type WritableSignal } from '@angular/core';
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

const setup = () =>
    TestBed.configureTestingModule({
        imports: [
            HostComponent,
            TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
        ],
    });

const options: PillTreeNode[] = [
    {
        value: 'food',
        label: 'Food',
        children: [
            { value: 'food.groceries', label: 'Groceries' },
            { value: 'food.restaurants', label: 'Restaurants' },
        ],
    },
    {
        value: 'transport',
        label: 'Transport',
        children: [
            { value: 'transport.gas', label: 'Gas' },
            { value: 'transport.parking', label: 'Parking' },
        ],
    },
];

@Component({
    standalone: true,
    imports: [LibPillTreePanelComponent],
    template: `
        <button #t>Trigger</button>
        <lib-pill-tree-panel
            [options]="optionsSig()"
            [(value)]="value"
            [label]="label()"
            [triggerElement]="t" />
    `,
})
class HostComponent {
    optionsSig = signal<PillTreeNode[]>(options);
    value: WritableSignal<string[]> = signal<string[]>([]);
    label = signal('Categories');
}

/** The owner's case (#1155): a searchable single-select panel with a payee already chosen. */
@Component({
    standalone: true,
    imports: [LibPillTreePanelComponent],
    template: `
        <button #t>Payee</button>
        <lib-pill-tree-panel
            [options]="payees"
            [multi]="false"
            [(singleValue)]="payee"
            label="Payee"
            searchPlaceholder="Search payees..."
            [triggerElement]="t" />
    `,
})
class SearchableSingleHostComponent {
    payees: PillTreeNode[] = [
        { value: 'amazon', label: 'Amazon' },
        { value: 'costco', label: 'Costco' },
        { value: 'target', label: 'Target' },
    ];
    payee = signal<string | null>('costco');
}

/** The ring rule, scoped to a tree that holds focus. */
const RING = '.tree-list:focus-within .tree-item[data-active="true"]';

/** Let the overlay's one-frame-deferred initial focus run (rAF is a timer in test-setup). */
const nextFrame = () => new Promise<void>(resolve => setTimeout(resolve, 0));

describe('LibPillTreePanelComponent', () => {
    it('exposes nested groups under their treeitems with independent names and levels', async () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.optionsSig.set([{
            value: 'root', label: 'Root', expanded: true,
            children: [{ value: 'branch', label: 'Branch', expanded: true,
                children: [{ value: 'leaf', label: 'Leaf', disabled: true }] }],
        }]);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        const panel = fixture.debugElement.query(({ name }) => name === 'lib-pill-tree-panel')
            .componentInstance as LibPillTreePanelComponent;
        panel.openPopup();
        fixture.detectChanges();
        await fixture.whenStable();
        const popup = document.querySelector('.lib-pill-tree-popup.is-open')!;
        const items = popup.querySelectorAll<HTMLElement>('[role="treeitem"]');
        expect(items.length).toBe(3);
        for (const [index, item] of Array.from(items).entries()) {
            expect(item.getAttribute('aria-level')).toBe(String(index + 1));
            const label = document.getElementById(item.getAttribute('aria-labelledby')!);
            expect(label?.textContent).toBe(['Root', 'Branch', 'Leaf'][index]);
            const indicator = item.querySelector('.tree-selection-indicator')!;
            expect(indicator.getAttribute('aria-hidden')).toBe('true');
            expect(indicator.querySelector(
                'input, button, select, textarea, a[href], [tabindex], [contenteditable]',
            )).toBeNull();
            expect(indicator.hasAttribute('tabindex')).toBe(false);
        }
        expect(popup.querySelector('input[type="checkbox"]')).toBeNull();
        expect(items[2].getAttribute('aria-disabled')).toBe('true');
        expect(items[2].querySelector('.tree-selection-indicator.is-disabled')).not.toBeNull();
        for (const group of popup.querySelectorAll('[role="group"]')) {
            expect(group.parentElement?.getAttribute('role')).toBe('treeitem');
            expect(group.querySelector(':scope > [role="treeitem"]')).not.toBeNull();
        }
        panel.closePopup(false);
    });

    it('two-way binding via [(value)] reflects programmatic changes (regression: model-shadow bug)', () => {
        // The panel must NOT redeclare a manual `valueChange = output<>()`; doing so silently
        // shadows the model signal's auto-generated output and breaks parent-child sync.
        // This test guards against that regression — same shape as lib-pill-select-panel.spec.ts.
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-pill-tree-panel');
        expect(panelDe).not.toBeNull();
        const panelInst = panelDe.componentInstance as LibPillTreePanelComponent;

        // Setting value on the child should propagate to the host through the model output.
        panelInst.value.set(['food.groceries']);
        fixture.detectChanges();
        expect(fixture.componentInstance.value()).toEqual(['food.groceries']);

        panelInst.value.set([]);
        fixture.detectChanges();
        expect(fixture.componentInstance.value()).toEqual([]);
    });

    it('clearSelection() empties value and emits selectionChange', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.value.set(['food.groceries', 'food.restaurants']);
        fixture.detectChanges();

        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-pill-tree-panel');
        const panelInst = panelDe.componentInstance as LibPillTreePanelComponent;

        let lastEvent: { value: string[] } | null = null;
        panelInst.selectionChange.subscribe(e => (lastEvent = e));

        panelInst.clearSelection();
        fixture.detectChanges();

        expect(fixture.componentInstance.value()).toEqual([]);
        expect(lastEvent).not.toBeNull();
        expect(lastEvent!.value).toEqual([]);
    });

    it('displayValue falls back to the configured label when nothing is selected', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-pill-tree-panel');
        const panelInst = panelDe.componentInstance as LibPillTreePanelComponent;
        expect(panelInst.displayValue()).toBe('Categories');
    });

    it('displayValue returns the matched leaf label when a single leaf is selected', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.value.set(['food.groceries']);
        fixture.detectChanges();

        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-pill-tree-panel');
        const panelInst = panelDe.componentInstance as LibPillTreePanelComponent;
        expect(panelInst.displayValue()).toBe('Groceries');
    });

    it('Enter on the active parent node toggles its expansion', async () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        // treeNodes is seeded in an afterRenderEffect — wait for it before querying the tree.
        await fixture.whenStable();
        fixture.detectChanges();

        const parentItem = fixture.nativeElement.querySelector(
            '[data-value="food"]',
        ) as HTMLElement;
        expect(parentItem).not.toBeNull();
        // The Aria tree marks its active item with data-active (first item by default).
        expect(parentItem.getAttribute('data-active')).toBe('true');
        const group = fixture.nativeElement.querySelector('.tree-group') as HTMLElement;
        expect(group.classList.contains('is-expanded')).toBe(false);

        // The tree's own keydown handler swallows keys it handles (stopPropagation), so
        // the panel-level Enter branch fires for keydowns that bypass the tree list —
        // dispatch from the tree body, which the panel handler resolves against the
        // active item.
        const treeBody = fixture.nativeElement.querySelector('.tree-body') as HTMLElement;
        treeBody.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
        );
        fixture.detectChanges();
        expect(group.classList.contains('is-expanded')).toBe(true);

        treeBody.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
        );
        fixture.detectChanges();
        expect(group.classList.contains('is-expanded')).toBe(false);
    });

    it('displayValue summarises multi-selection by leaf count, ignoring parent values', () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        // Two leaves under different parents — neither parent is selected so no cascading.
        // The count must be 2 (leaves only).
        fixture.componentInstance.value.set(['food.groceries', 'transport.gas']);
        fixture.detectChanges();

        const panelDe = fixture.debugElement.query(({ name }) => name === 'lib-pill-tree-panel');
        const panelInst = panelDe.componentInstance as LibPillTreePanelComponent;
        expect(panelInst.displayValue()).toBe('Categories: 2 selected');
    });

    describe('focus indicator: search box OR list, never both (#1155)', () => {
        const openSearchablePanel = async () => {
            TestBed.configureTestingModule({
                imports: [
                    SearchableSingleHostComponent,
                    TranslateModule.forRoot({
                        loader: { provide: TranslateLoader, useClass: FakeLoader },
                    }),
                ],
            });
            const fixture = TestBed.createComponent(SearchableSingleHostComponent);
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();

            const panel = fixture.debugElement.query(({ name }) => name === 'lib-pill-tree-panel')
                .componentInstance as LibPillTreePanelComponent;
            panel.openPopup();
            fixture.detectChanges();
            await nextFrame();
            await fixture.whenStable();
            fixture.detectChanges();

            // Lifted into the overlay container, so query the document.
            const popup = document.querySelector('.lib-pill-tree-popup.is-open') as HTMLElement;
            expect(popup).not.toBeNull();
            return { fixture, panel, popup };
        };

        it('opens with focus in the search input and no tree item focused or ringed', async () => {
            const { panel, popup } = await openSearchablePanel();

            const search = popup.querySelector('input[type="search"]') as HTMLInputElement;
            expect(document.activeElement).toBe(search);

            const treeList = popup.querySelector('.tree-list') as HTMLElement;
            const items = Array.from(popup.querySelectorAll<HTMLElement>('.tree-item'));
            expect(items.length).toBe(3);
            expect(items).not.toContain(document.activeElement);
            expect(treeList.contains(document.activeElement)).toBe(false);

            // Roving focus still keeps an active item while focus is in the search box —
            // which is exactly why the ring has to be scoped rather than keyed on data-active.
            expect(popup.querySelector('.tree-item[data-active="true"]')).not.toBeNull();
            expect(popup.querySelectorAll(RING).length).toBe(0);

            panel.closePopup(false);
        });

        it('keeps the pre-selected item visibly selected while focus is in the search input', async () => {
            const { panel, popup } = await openSearchablePanel();

            const selected = popup.querySelector('[data-value="costco"]') as HTMLElement;
            expect(selected.classList.contains('is-selected')).toBe(true);
            expect(selected.getAttribute('aria-selected')).toBe('true');
            expect(selected.querySelector('.check-icon')).not.toBeNull();

            panel.closePopup(false);
        });

        it('ArrowDown from the search moves focus into the tree and rings the active item', async () => {
            const { fixture, panel, popup } = await openSearchablePanel();

            const search = popup.querySelector('input[type="search"]') as HTMLInputElement;
            search.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
            );
            fixture.detectChanges();

            const treeList = popup.querySelector('.tree-list') as HTMLElement;
            expect(treeList.contains(document.activeElement)).toBe(true);
            expect(document.activeElement).not.toBe(search);

            // Exactly one ring, on the item Aria marks active.
            const ringed = Array.from(popup.querySelectorAll(RING));
            expect(ringed.length).toBe(1);
            expect(ringed[0]).toBe(popup.querySelector('.tree-item[data-active="true"]'));

            panel.closePopup(false);
        });

        it('ships the ring only under the focus-within scope', async () => {
            const { panel } = await openSearchablePanel();

            const css = Array.from(document.querySelectorAll('style'))
                .map(style => style.textContent)
                .join('\n');
            expect(css).toMatch(
                /\.tree-list:focus-within \.tree-item\[data-active=['"]?true['"]?\] > \.tree-row\s*\{[^}]*outline:\s*2px solid/,
            );
            // No rule draws an outline on a pill-tree item from data-active alone.
            expect(css).not.toMatch(
                /\.lib-pill-tree-popup \.tree-item\[data-active=['"]?true['"]?\]\s*\{[^}]*outline:\s*2px/,
            );

            panel.closePopup(false);
        });
    });
});
