import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Component, type ElementRef, viewChild } from '@angular/core';
import { OverlayPositionBuilder } from '@angular/cdk/overlay';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';
import { LibPillTreePanelComponent } from './lib-pill-tree-panel.component';
import type { PillTreeNode } from './lib-pill-tree.types';

/**
 * `openPopup({ trigger })` — open the panel at another element than its
 * `triggerElement` (a grid header cell, #1155), for that opening only.
 */

class FakeLoader {
    getTranslation() {
        return of({});
    }
}

const OPTIONS: PillTreeNode[] = [
    { value: 'food', label: 'Food' },
    { value: 'transport', label: 'Transport' },
];

@Component({
    standalone: true,
    imports: [LibPillTreePanelComponent],
    template: `
        <button #pill type="button">Categories</button>
        <button #header type="button">Category header</button>
        <lib-pill-tree-panel
            [options]="options"
            [searchable]="false"
            label="Categories"
            [triggerElement]="pill" />
    `,
})
class HostComponent {
    readonly options = OPTIONS;
    readonly pill = viewChild.required<ElementRef<HTMLButtonElement>>('pill');
    readonly header = viewChild.required<ElementRef<HTMLButtonElement>>('header');
    readonly panel = viewChild.required(LibPillTreePanelComponent);
}

describe('LibPillTreePanelComponent openPopup({ trigger })', () => {
    let fixture: ComponentFixture<HostComponent>;
    let host: HostComponent;
    let connectedTo: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [
                HostComponent,
                TranslateModule.forRoot({
                    loader: { provide: TranslateLoader, useClass: FakeLoader },
                }),
            ],
        });
        fixture = TestBed.createComponent(HostComponent);
        host = fixture.componentInstance;
        document.body.appendChild(fixture.nativeElement as HTMLElement);
        fixture.detectChanges();
        connectedTo = vi.spyOn(OverlayPositionBuilder.prototype, 'flexibleConnectedTo');
    });

    afterEach(() => {
        host.panel().closePopup(false);
        connectedTo.mockRestore();
        (fixture.nativeElement as HTMLElement).remove();
    });

    /** Focus something inside the open popup, as its deferred initial focus would. */
    const focusInsidePopup = () => {
        const item = document.querySelector<HTMLElement>(
            '.lib-pill-tree-overlay [role="treeitem"]',
        );
        expect(item).not.toBeNull();
        item!.focus();
        expect(document.activeElement).toBe(item);
    };

    it('initially focuses a treeitem without search and restores the alternate trigger on Escape', async () => {
        await fixture.whenStable();
        const header = host.header().nativeElement;
        host.panel().openPopup({ trigger: header });
        fixture.detectChanges();
        await fixture.whenStable();
        await new Promise<void>(resolve => setTimeout(resolve, 0));
        const popup = document.querySelector('.lib-pill-tree-popup.is-open')!;
        expect(popup.contains(document.activeElement)).toBe(true);
        expect(document.activeElement?.getAttribute('role')).toBe('treeitem');
        expect(popup.querySelector('input')).toBeNull();
        document.activeElement!.dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        );
        fixture.detectChanges();
        expect(host.panel().isOpen()).toBe(false);
        expect(document.activeElement).toBe(header);
    });

    it('anchors to the given element and restores focus to it on close', () => {
        const header = host.header().nativeElement;

        host.panel().openPopup({ trigger: header });
        fixture.detectChanges();

        expect(host.panel().isOpen()).toBe(true);
        expect(connectedTo).toHaveBeenCalledTimes(1);
        expect(connectedTo).toHaveBeenLastCalledWith(header);

        focusInsidePopup();
        host.panel().closePopup();

        expect(host.panel().isOpen()).toBe(false);
        expect(document.activeElement).toBe(header);
    });

    it('applies to that opening only — the next plain openPopup() uses triggerElement', () => {
        const header = host.header().nativeElement;
        const pill = host.pill().nativeElement;

        host.panel().openPopup({ trigger: header });
        fixture.detectChanges();
        host.panel().closePopup(false);

        host.panel().openPopup();
        fixture.detectChanges();
        expect(connectedTo).toHaveBeenLastCalledWith(pill);

        focusInsidePopup();
        host.panel().closePopup();
        expect(document.activeElement).toBe(pill);
    });

    it('togglePopup() still opens at triggerElement', () => {
        host.panel().togglePopup();
        fixture.detectChanges();
        expect(connectedTo).toHaveBeenLastCalledWith(host.pill().nativeElement);
    });
});
