import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import {
    LibEmptyStateComponent,
    type LibEmptyStateHeadingLevel,
    type LibEmptyStateLayout,
} from './lib-empty-state.component';

@Component({
    standalone: true,
    imports: [LibEmptyStateComponent],
    template: `
        <lib-empty-state
            [icon]="icon()"
            [heading]="heading()"
            [headingLevel]="headingLevel()"
            [body]="body()"
            [layout]="layout()">
            @if (extra()) {
                <span class="extra">See the <a href="/help">guide</a>.</span>
            }
            @if (action()) {
                <button libEmptyStateAction type="button">Add a payee</button>
            }
            @if (art()) {
                <img libEmptyStateArt class="art" alt="" aria-hidden="true" src="data:," />
            }
        </lib-empty-state>
    `,
})
class HostComponent {
    icon = signal<string | undefined>('storefront');
    heading = signal<string | undefined>('No payees yet');
    headingLevel = signal<LibEmptyStateHeadingLevel | undefined>(undefined);
    body = signal<string | undefined>('Payees appear as you add transactions.');
    layout = signal<LibEmptyStateLayout>('stacked');
    extra = signal(false);
    action = signal(false);
    art = signal(false);
}

@Component({
    standalone: true,
    imports: [LibEmptyStateComponent],
    template: `<lib-empty-state heading="Nothing here" headingLevel="3" />`,
})
class StaticAttrHostComponent {}

describe('LibEmptyStateComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const el = () => fixture.nativeElement.querySelector('lib-empty-state') as HTMLElement;
        const q = (sel: string) => el().querySelector(sel) as HTMLElement | null;
        const set = (fn: (h: HostComponent) => void) => {
            fn(fixture.componentInstance);
            fixture.detectChanges();
        };
        return { el, q, set };
    };

    it('renders the heading as a paragraph by default, and the body after it', () => {
        const { q } = setup();
        const heading = q('.lib-empty-state__heading')!;
        expect(heading.tagName).toBe('P');
        expect(heading.textContent!.trim()).toBe('No payees yet');
        expect(q('.lib-empty-state__body')!.textContent!.trim()).toBe('Payees appear as you add transactions.');
    });

    it.each<LibEmptyStateHeadingLevel>([2, 3, 4, 5, 6])('renders an <h%i> when headingLevel says so', (level) => {
        const { q, set } = setup();
        set((h) => h.headingLevel.set(level));
        expect(q('.lib-empty-state__heading')!.tagName).toBe(`H${level}`);
    });

    it('accepts headingLevel as a static attribute string', () => {
        TestBed.configureTestingModule({ imports: [StaticAttrHostComponent] });
        const fixture = TestBed.createComponent(StaticAttrHostComponent);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.lib-empty-state__heading').tagName).toBe('H3');
    });

    it('keeps the icon decorative', () => {
        const { q } = setup();
        const icon = q('lib-icon')!;
        expect(icon.getAttribute('aria-hidden')).toBe('true');
        expect(icon.querySelector('use')?.getAttribute('href')).toBe('#mi-storefront');
    });

    it('omits what it is not given', () => {
        const { q, set } = setup();
        set((h) => {
            h.icon.set(undefined);
            h.body.set(undefined);
        });
        expect(q('lib-icon')).toBeNull();
        expect(q('.lib-empty-state__body')).toBeNull();
        expect(q('.lib-empty-state__heading')).not.toBeNull();
    });

    it('sets no live-region role of its own', () => {
        const { el } = setup();
        expect(el().hasAttribute('role')).toBe(false);
    });

    it('projects free content into the text column and actions into the action slot', () => {
        const { q, set } = setup();
        set((h) => {
            h.extra.set(true);
            h.action.set(true);
        });
        expect(q('.lib-empty-state__text .extra a')!.getAttribute('href')).toBe('/help');
        expect(q('.lib-empty-state__actions button')!.textContent!.trim()).toBe('Add a payee');
        expect(q('.lib-empty-state__text button')).toBeNull();
    });

    it('draws projected art first, above the icon and outside the text column', () => {
        const { el, q, set } = setup();
        set((h) => h.art.set(true));
        const art = q('.art')!;
        expect(el().firstElementChild).toBe(art);
        expect(art.nextElementSibling!.tagName.toLowerCase()).toBe('lib-icon');
        expect(q('.lib-empty-state__text .art')).toBeNull();
        expect(q('.lib-empty-state__actions .art')).toBeNull();
    });

    it('exposes the layout for styling', () => {
        const { el, set } = setup();
        expect(el().getAttribute('data-layout')).toBe('stacked');
        set((h) => h.layout.set('inline'));
        expect(el().getAttribute('data-layout')).toBe('inline');
    });
});
