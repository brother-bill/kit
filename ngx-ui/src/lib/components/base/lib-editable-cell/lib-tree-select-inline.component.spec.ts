import { ChangeDetectionStrategy, Component, Injectable, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FocusTrapFactory, InteractivityChecker } from '@angular/cdk/a11y';
import { beforeEach, describe, expect, it } from 'vitest';
import { LibTreeSelectInlineComponent } from './lib-tree-select-inline.component';
import type { PillTreeNode } from '../lib-pill-tree/lib-pill-tree.types';

/**
 * jsdom lays nothing out, so CDK's checker reports every element invisible and
 * a focus trap finds nothing to focus. Everything here is rendered, so say so;
 * tabbability (tabindex, disabled, DOM order) is still decided by the CDK.
 */
@Injectable()
class RenderedInteractivityChecker extends InteractivityChecker {
    override isVisible(): boolean {
        return true;
    }
}

@Component({
    imports: [LibTreeSelectInlineComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <div class="edit-panel">
            <lib-tree-select-inline
                [options]="options"
                [(value)]="value"
                [isOpen]="true"
                searchPlaceholder="Search categories..." />
        </div>
    `,
})
class HostComponent {
    readonly options: PillTreeNode[] = [
        { value: 'groceries', label: 'Groceries' },
        { value: 'rent', label: 'Rent' },
        {
            value: 'transport',
            label: 'Transport',
            children: [
                { value: 'transport.gas', label: 'Gas' },
                { value: 'transport.parking', label: 'Parking' },
            ],
        },
    ];
    readonly value = signal<string | null>('rent');
}

/** The ring rule, scoped to a tree that holds focus. */
const RING = '.tree-list:focus-within .tree-item[data-active="true"]';

/**
 * The inline editor has no overlay of its own: lib-cell-edit-panel opens it and
 * moves focus in with its CDK focus trap (`focusInitialElementWhenReady`), which
 * lands on the first tabbable element. Roving tabindex makes the active tree
 * item tabbable too, so this is where "the search box, not the list" is decided.
 */
describe('LibTreeSelectInlineComponent — focus indicator (#1155)', () => {
    let fixture: ComponentFixture<HostComponent>;
    let el: HTMLElement;

    const search = () => el.querySelector<HTMLInputElement>('.search-header input')!;
    const treeList = () => el.querySelector<HTMLElement>('.tree-list')!;
    const activeItem = () => el.querySelector<HTMLElement>('.tree-item[data-active="true"]');

    beforeEach(async () => {
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [{ provide: InteractivityChecker, useClass: RenderedInteractivityChecker }],
        });
        fixture = TestBed.createComponent(HostComponent);
        el = fixture.nativeElement as HTMLElement;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        // Open the way lib-cell-edit-panel does.
        const trap = TestBed.inject(FocusTrapFactory).create(
            el.querySelector<HTMLElement>('.edit-panel')!,
        );
        await trap.focusInitialElementWhenReady();
    });

    it('opens with focus in the search input, not on a tree item', () => {
        expect(document.activeElement).toBe(search());

        const items = Array.from(el.querySelectorAll<HTMLElement>('.tree-item'));
        expect(items.length).toBeGreaterThan(0);
        expect(items).not.toContain(document.activeElement);
        expect(treeList().contains(document.activeElement)).toBe(false);
    });

    it('shows no ring on the list while focus is in the search input', () => {
        // Roving focus keeps an active item regardless of where focus is.
        expect(activeItem()).not.toBeNull();
        expect(el.querySelectorAll(RING).length).toBe(0);
    });

    it('keeps the pre-selected item visibly selected', () => {
        const selected = el.querySelector<HTMLElement>('[data-value="rent"]')!;
        expect(selected.classList.contains('is-selected')).toBe(true);
        expect(selected.getAttribute('aria-selected')).toBe('true');
        expect(selected.querySelector('.check-icon')).not.toBeNull();
    });

    it('ArrowDown from the search focuses the active item, which then carries the ring', () => {
        search().dispatchEvent(
            new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
        );
        fixture.detectChanges();

        const active = activeItem();
        expect(active).not.toBeNull();
        expect(document.activeElement).toBe(active);

        const ringed = Array.from(el.querySelectorAll(RING));
        expect(ringed).toEqual([active]);
    });

    it('ships the ring only under the focus-within scope', () => {
        const css = Array.from(document.querySelectorAll('style'))
            .map(style => style.textContent)
            .filter(text => text.includes('lib-tree-select-inline'))
            .join('\n');
        expect(css).toMatch(
            /\.tree-list:focus-within \.tree-item\[data-active=['"]?true['"]?\]\s*\{[^}]*outline:\s*2px solid/,
        );
        // Unscoped — nested under .tree-item, or flattened — the ring sat on the
        // active item while focus was in the search box.
        expect(css).not.toMatch(/&\[data-active=['"]?true['"]?\]\s*\{[^}]*outline/);
        expect(css).not.toMatch(
            /lib-tree-select-inline \.tree-item\[data-active=['"]?true['"]?\]\s*\{[^}]*outline/,
        );
    });
});
