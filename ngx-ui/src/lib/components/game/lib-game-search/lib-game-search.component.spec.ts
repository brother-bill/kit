import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it, vi } from 'vitest';
import { LibGameSearchComponent } from './lib-game-search.component';

@Component({
    standalone: true,
    imports: [LibGameSearchComponent],
    template: `
        <div (keydown)="bubbled.push($event.key)">
            <lib-game-search
                [(value)]="query"
                label="Search"
                placeholder="Item name"
                [labelHidden]="labelHidden()"
                [readonly]="readonly()"
                describedBy="hint"
                controls="list"
                (fieldClick)="clicks = clicks + 1"
                (cleared)="clears = clears + 1" />
        </div>
    `,
})
class HostComponent {
    readonly query = signal('');
    readonly labelHidden = signal(false);
    readonly readonly = signal(false);
    readonly bubbled: string[] = [];
    clicks = 0;
    clears = 0;
}

function setup(configure: (host: HostComponent) => void = () => undefined) {
    const fixture: ComponentFixture<HostComponent> = TestBed.createComponent(HostComponent);
    configure(fixture.componentInstance);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const field = () => root.querySelector<HTMLInputElement>('input')!;
    const clearButton = () => root.querySelector<HTMLButtonElement>('.lib-game-search__clear');
    const type = (text: string) => {
        field().value = text;
        field().dispatchEvent(new Event('input', { bubbles: true }));
        fixture.detectChanges();
    };
    const key = (k: string, init: KeyboardEventInit = {}) => {
        const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
        field().dispatchEvent(event);
        fixture.detectChanges();
        return event;
    };
    return { fixture, host: fixture.componentInstance, root, field, clearButton, type, key };
}

describe('LibGameSearchComponent', () => {
    it('is a labelled native search field, with no clear button while empty', () => {
        const { root, field, clearButton } = setup();
        const label = root.querySelector('label')!;
        expect(field().type).toBe('search');
        expect(label.getAttribute('for')).toBe(field().id);
        expect(label.textContent.trim()).toBe('Search');
        expect(label.classList).not.toContain('lib-sr-only');
        expect(field().getAttribute('placeholder')).toBe('Item name');
        expect(field().getAttribute('aria-describedby')).toBe('hint');
        expect(field().getAttribute('aria-controls')).toBe('list');
        expect(field().getAttribute('autocomplete')).toBe('off');
        expect(clearButton()).toBeNull();
    });

    it('keeps a hidden label for a screen reader', () => {
        const { root } = setup(h => h.labelHidden.set(true));
        expect(root.querySelector('label')!.classList).toContain('lib-sr-only');
    });

    it('writes the model on every input and shows a named game-button clear', () => {
        const { host, field, clearButton, type } = setup();
        type('ora');
        expect(host.query()).toBe('ora');
        const clear = clearButton()!;
        expect(clear.classList).toContain('lib-game-btn');
        expect(clear.getAttribute('type')).toBe('button');
        expect(clear.getAttribute('aria-label')).toBe('Clear search');
        expect(clear.getAttribute('aria-controls')).toBe(field().id);
    });

    it('reflects a value the host sets', () => {
        const { host, fixture, field, clearButton } = setup();
        host.query.set('berry');
        fixture.detectChanges();
        expect(field().value).toBe('berry');
        expect(clearButton()).not.toBeNull();
    });

    it('clears on the button and puts focus back in the field', () => {
        const { host, fixture, field, clearButton, type } = setup();
        type('seed');
        clearButton()!.focus();
        clearButton()!.click();
        fixture.detectChanges();
        expect(host.query()).toBe('');
        expect(field().value).toBe('');
        expect(host.clears).toBe(1);
        expect(clearButton()).toBeNull();
        expect(document.activeElement).toBe(field());
    });

    it('clears on Escape and keeps the key from the enclosing dialog', () => {
        const { host, field, type, key } = setup();
        type('apple');
        const escape = key('Escape');
        expect(escape.defaultPrevented).toBe(true);
        expect(host.bubbled).not.toContain('Escape');
        expect(host.query()).toBe('');
        expect(field().value).toBe('');
        expect(host.clears).toBe(1);
    });

    it('lets Escape bubble from an empty field, so the dialog closes as before', () => {
        const { host, key } = setup();
        const escape = key('Escape');
        expect(escape.defaultPrevented).toBe(false);
        expect(host.bubbled).toEqual(['Escape']);
        expect(host.clears).toBe(0);
    });

    it('leaves the caret keys and a modified Escape alone', () => {
        const { host, type, key } = setup();
        type('apple');
        for (const k of ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter']) {
            expect(key(k).defaultPrevented).toBe(false);
        }
        expect(key('Escape', { shiftKey: true }).defaultPrevented).toBe(false);
        expect(host.query()).toBe('apple');
    });

    it('reports a click on the field, and goes read-only while something else types', () => {
        const { host, fixture, field } = setup();
        field().click();
        expect(host.clicks).toBe(1);
        host.readonly.set(true);
        fixture.detectChanges();
        expect(field().readOnly).toBe(true);
    });

    it('focuses the field on request', () => {
        const { fixture, field } = setup();
        const search = fixture.debugElement.query(By.directive(LibGameSearchComponent)).componentInstance as LibGameSearchComponent;
        const spy = vi.spyOn(field(), 'focus');
        search.focus();
        expect(spy).toHaveBeenCalled();
    });
});
