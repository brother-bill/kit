import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { TranslateLoader, TranslateModule, TranslateService } from '@ngx-translate/core';
import { describe, it, expect, vi } from 'vitest';
import { Subject, of } from 'rxjs';
import { LibPillTreeTriggerDirective } from './lib-pill-tree-trigger.directive';

class FakeLoader {
    getTranslation() {
        return of({});
    }
}

interface FakeTree {
    isOpen: () => boolean;
    treeId: string;
    togglePopup: () => void;
    openPopup: () => void;
    label: () => string;
    displayValue: () => string;
}

function makeTree(initialOpen = false): {
    tree: FakeTree;
    toggleSpy: ReturnType<typeof vi.fn>;
    openSpy: ReturnType<typeof vi.fn>;
    setOpen: (v: boolean) => void;
} {
    const isOpen = signal(initialOpen);
    const toggleSpy = vi.fn();
    const openSpy = vi.fn();
    return {
        tree: {
            isOpen: () => isOpen(),
            treeId: 'tree-1',
            togglePopup: toggleSpy as unknown as () => void,
            openPopup: openSpy as unknown as () => void,
            label: () => 'Cat',
            displayValue: () => 'val',
        },
        toggleSpy,
        openSpy,
        setOpen: (v: boolean) => isOpen.set(v),
    };
}

@Component({
    standalone: true,
    imports: [LibPillTreeTriggerDirective],
    template: `<button libPillTreeTrigger [tree]="tree" [customAriaLabel]="custom()">Trigger</button>`,
})
class HostComponent {
    tree!: FakeTree;
    custom = signal<string | undefined>(undefined);
}

const setupNoTranslate = () => {
    // Provide TranslateService as `null` so the directive's `optional: true` injection
    // returns null and the English-fallback branch runs. We still import TranslateModule
    // so the framework's TranslateStore lookup chain doesn't blow up.
    TestBed.configureTestingModule({
        imports: [
            HostComponent,
            TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
        ],
        providers: [{ provide: TranslateService, useValue: null }],
    });
};

const setupWithTranslate = (instant: (k: string, p?: Record<string, unknown>) => string) => {
    const fakeTranslate = {
        onLangChange: new Subject(),
        onTranslationChange: new Subject(),
        onDefaultLangChange: new Subject(),
        instant,
    };
    TestBed.configureTestingModule({
        imports: [
            HostComponent,
            TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
        ],
        providers: [{ provide: TranslateService, useValue: fakeTranslate }],
    });
};

describe('LibPillTreeTriggerDirective', () => {
    it('sets aria-haspopup="tree" on the host button', () => {
        const { tree } = makeTree(false);
        setupNoTranslate();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.tree = tree;
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        expect(button.getAttribute('aria-haspopup')).toBe('tree');
    });

    it('toggles aria-expanded and aria-controls based on tree.isOpen()', () => {
        const { tree, setOpen } = makeTree(false);
        setupNoTranslate();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.tree = tree;
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        expect(button.getAttribute('aria-expanded')).toBe('false');
        expect(button.getAttribute('aria-controls')).toBeNull();

        setOpen(true);
        fixture.detectChanges();
        expect(button.getAttribute('aria-expanded')).toBe('true');
        expect(button.getAttribute('aria-controls')).toBe('tree-1');
    });

    it('calls togglePopup on click', () => {
        const { tree, toggleSpy } = makeTree(false);
        setupNoTranslate();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.tree = tree;
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        button.click();
        expect(toggleSpy).toHaveBeenCalledTimes(1);
    });

    it('falls back to English aria-label when no TranslateService is provided', () => {
        const { tree } = makeTree(false);
        setupNoTranslate();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.tree = tree;
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        expect(button.getAttribute('aria-label')).toBe('Cat filter, val');
    });

    it('uses TranslateService output for aria-label when provided', () => {
        const { tree } = makeTree(false);
        setupWithTranslate(
            (key, params) => `${key}:${params?.['label']}=${params?.['value']}`,
        );
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.tree = tree;
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        expect(button.getAttribute('aria-label')).toBe('a11y.filter_with_value:Cat=val');
    });

    it('customAriaLabel input wins over computed label', () => {
        const { tree } = makeTree(false);
        setupNoTranslate();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.tree = tree;
        fixture.componentInstance.custom.set('Custom override');
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        expect(button.getAttribute('aria-label')).toBe('Custom override');
    });
});
