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

describe('LibPillTreePanelComponent', () => {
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
});
