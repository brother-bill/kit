import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { LibAccountMenuComponent } from './lib-account-menu.component';
import { LibAccountMenuItemComponent } from './lib-account-menu-item.component';
import type { LibAccountSignOutState } from './lib-account-menu.types';

@Component({
    imports: [LibAccountMenuComponent, LibAccountMenuItemComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <lib-account-menu
            [name]="name()"
            [email]="email()"
            [signOutState]="state()"
            (switchAccount)="events.push('switch')"
            (signOut)="events.push('sign-out')">
            @if (withAppItems()) {
                <lib-account-menu-item label="Settings" icon="settings" (selected)="events.push('settings')" />
                <lib-account-menu-item label="Admin" [disabled]="true" (selected)="events.push('admin')" />
            }
        </lib-account-menu>
    `,
})
class HostComponent {
    readonly name = signal<string | null>('Ada Lovelace');
    readonly email = signal('ada@example.com');
    readonly state = signal<LibAccountSignOutState>('idle');
    readonly withAppItems = signal(false);
    readonly events: string[] = [];
}

@Component({
    imports: [LibAccountMenuComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <lib-account-menu
            email="joueur@example.com"
            signOutState="failed"
            accountLabel="Compte"
            signedInAsLabel="Connecté en tant que"
            switchAccountLabel="Changer de compte"
            signOutLabel="Se déconnecter"
            signOutFailedLabel="Toujours connecté sur ce navigateur."
            retrySignOutLabel="Réessayer de se déconnecter" />
    `,
})
class TranslatedHostComponent {}

const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

/**
 * lib-menu lifts the panel into the overlay on the next frame, and the overlay
 * moves focus in on the one after; let both (and their microtasks) land.
 */
async function settleFrames(fixture: ComponentFixture<unknown>) {
    for (let i = 0; i < 3; i++) {
        fixture.detectChanges();
        await nextFrame();
        await Promise.resolve();
    }
    fixture.detectChanges();
}

const key = (target: Element, name: string) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));

describe('LibAccountMenuComponent', () => {
    let fixture: ComponentFixture<HostComponent>;
    let host: HostComponent;
    const rendered: ComponentFixture<unknown>[] = [];

    afterEach(() => rendered.splice(0).forEach(f => f.destroy()));

    function render(setup?: (host: HostComponent) => void) {
        fixture = TestBed.createComponent(HostComponent);
        rendered.push(fixture);
        host = fixture.componentInstance;
        setup?.(host);
        // Attached, so focus moves are real.
        document.body.appendChild(fixture.nativeElement);
        fixture.detectChanges();
        return fixture;
    }

    const trigger = () =>
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
            '.lib-account-menu__trigger',
        )!;
    const panel = () => document.querySelector<HTMLElement>('.lib-menu-panel')!;
    const items = () => Array.from(panel().querySelectorAll<HTMLElement>('[role="menuitem"]'));
    const itemNames = () => items().map(item => item.textContent!.trim());
    /** The header's lines, as a screen reader reads them out of the description. */
    const headerParts = (header: HTMLElement) =>
        Array.from(header.children).map(child => child.textContent!.trim());
    const status = () =>
        (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[role="status"]')!;

    const settle = () => settleFrames(fixture);

    /** Open from the keyboard, as a keyboard user would. */
    async function openWithKeyboard() {
        trigger().focus();
        key(trigger(), 'Enter');
        await settle();
    }

    describe('the trigger', () => {
        it('is a button showing the name, named "Account: <name>", that opens a menu', () => {
            render();
            const button = trigger();

            expect(button.tagName).toBe('BUTTON');
            expect(button.getAttribute('type')).toBe('button');
            expect(button.textContent!.trim()).toBe('Ada Lovelace');
            expect(button.getAttribute('aria-label')).toBe('Account: Ada Lovelace');
            // Aria writes `true`, which ARIA defines as `menu`.
            expect(button.getAttribute('aria-haspopup')).toBe('true');
            expect(button.getAttribute('aria-expanded')).toBe('false');
            expect(button.getAttribute('aria-controls')).toBe(panel().id);
        });

        it('reads "Account" when the app holds no name (pmd-online)', () => {
            render(h => h.name.set(null));

            expect(trigger().textContent!.trim()).toBe('Account');
            expect(trigger().getAttribute('aria-label')).toBe('Account');
        });

        it('treats a blank name as no name', () => {
            render(h => h.name.set('   '));

            expect(trigger().getAttribute('aria-label')).toBe('Account');
        });

        it('keeps its icons out of the accessible tree', () => {
            render();

            for (const icon of Array.from(trigger().querySelectorAll('lib-icon'))) {
                expect(icon.getAttribute('aria-hidden')).toBe('true');
            }
        });
    });

    describe('the open menu', () => {
        it('opens from the keyboard into the overlay, focus on the first item', async () => {
            render();
            await openWithKeyboard();

            expect(trigger().getAttribute('aria-expanded')).toBe('true');
            expect(panel().classList).toContain('lib-menu-portaled');
            expect(panel().closest('.cdk-overlay-container')).not.toBeNull();
            expect(document.activeElement).toBe(items()[0]);
        });

        it('is a menu named "Account", described by the "Signed in as" header', async () => {
            render();
            await openWithKeyboard();

            const menu = panel();
            expect(menu.getAttribute('role')).toBe('menu');
            expect(menu.getAttribute('aria-label')).toBe('Account');
            const header = document.getElementById(menu.getAttribute('aria-describedby')!)!;
            expect(header).not.toBeNull();
            expect(menu.contains(header)).toBe(true);
            expect(headerParts(header)).toEqual(['Signed in as', 'Ada Lovelace', 'ada@example.com']);
        });

        it('shows only the email in the header when there is no name', async () => {
            render(h => h.name.set(null));
            await openWithKeyboard();

            const header = document.getElementById(panel().getAttribute('aria-describedby')!)!;
            expect(headerParts(header)).toEqual(['Signed in as', 'ada@example.com']);
        });

        it('the header is text: not an item and not focusable', async () => {
            render();
            await openWithKeyboard();

            const header = document.getElementById(panel().getAttribute('aria-describedby')!)!;
            expect(header.getAttribute('role')).toBeNull();
            expect(header.hasAttribute('tabindex')).toBe(false);
            expect(header.querySelector('[tabindex], button, a[href]')).toBeNull();
            expect(items()).not.toContain(header);
        });

        it('offers Switch account, then Sign out', async () => {
            render();
            await openWithKeyboard();

            expect(itemNames()).toEqual(['Switch account', 'Sign out']);
        });

        it("puts the app's own items first, in declaration order, then a separator", async () => {
            render(h => h.withAppItems.set(true));
            await openWithKeyboard();

            expect(itemNames()).toEqual(['Settings', 'Admin', 'Switch account', 'Sign out']);
            expect(items()[1].getAttribute('aria-disabled')).toBe('true');
            expect(panel().querySelectorAll('[role="separator"]').length).toBe(1);
        });

        it('ArrowDown and ArrowUp move between the items, End and Home jump', async () => {
            render(h => h.withAppItems.set(true));
            await openWithKeyboard();

            key(document.activeElement!, 'ArrowDown');
            fixture.detectChanges();
            expect(document.activeElement).toBe(items()[1]);

            key(document.activeElement!, 'End');
            fixture.detectChanges();
            expect(document.activeElement).toBe(items()[3]);

            key(document.activeElement!, 'ArrowUp');
            fixture.detectChanges();
            expect(document.activeElement).toBe(items()[2]);

            key(document.activeElement!, 'Home');
            fixture.detectChanges();
            expect(document.activeElement).toBe(items()[0]);
        });

        it('Escape closes it and returns focus to the trigger', async () => {
            render();
            await openWithKeyboard();

            key(document.activeElement!, 'Escape');
            fixture.detectChanges();
            await nextFrame();

            expect(trigger().getAttribute('aria-expanded')).toBe('false');
            expect(panel().classList).not.toContain('lib-menu-portaled');
            expect(document.activeElement).toBe(trigger());
            expect(host.events).toEqual([]);
        });
    });

    describe('choosing', () => {
        it('Enter on Switch account emits switchAccount once and closes the menu', async () => {
            render();
            await openWithKeyboard();

            key(items()[0], 'Enter');
            fixture.detectChanges();
            await nextFrame();

            expect(host.events).toEqual(['switch']);
            expect(trigger().getAttribute('aria-expanded')).toBe('false');
            expect(document.activeElement).toBe(trigger());
        });

        it('Space on Sign out emits signOut once', async () => {
            render();
            await openWithKeyboard();

            key(document.activeElement!, 'ArrowDown');
            fixture.detectChanges();
            key(document.activeElement!, ' ');
            fixture.detectChanges();
            await nextFrame();

            expect(host.events).toEqual(['sign-out']);
            expect(document.activeElement).toBe(trigger());
        });

        it('a click on Sign out emits signOut', async () => {
            render();
            await openWithKeyboard();

            items()[1].click();
            fixture.detectChanges();

            expect(host.events).toEqual(['sign-out']);
        });

        it("an app item reports through its own (selected); a disabled one does not", async () => {
            render(h => h.withAppItems.set(true));
            await openWithKeyboard();

            items()[1].click();
            items()[0].click();
            fixture.detectChanges();

            expect(host.events).toEqual(['settings']);
        });
    });

    describe('while signing out', () => {
        it('disables every item and reads "Signing out…"', async () => {
            render(h => {
                h.withAppItems.set(true);
                h.state.set('signing-out');
            });
            await openWithKeyboard();

            expect(itemNames()).toEqual(['Settings', 'Admin', 'Switch account', 'Signing out…']);
            for (const item of items()) expect(item.getAttribute('aria-disabled')).toBe('true');

            for (const item of items()) item.click();
            key(items()[2], 'Enter');
            fixture.detectChanges();
            expect(host.events).toEqual([]);
        });

        it('announces it through the polite live region', () => {
            render();
            expect(status().textContent!.trim()).toBe('');

            host.state.set('signing-out');
            fixture.detectChanges();

            // role="status" is aria-live="polite".
            expect(status().getAttribute('role')).toBe('status');
            expect(status().textContent!.trim()).toBe('Signing out…');
        });
    });

    describe('after a failed sign-out', () => {
        it('stays signed in: the trigger still names the account', () => {
            render(h => h.state.set('failed'));

            expect(trigger().getAttribute('aria-label')).toBe('Account: Ada Lovelace');
        });

        it('announces "You are still signed in" and describes the trigger with it', () => {
            render();
            host.state.set('failed');
            fixture.detectChanges();

            const message = 'Sign-out failed. You are still signed in on this browser.';
            expect(status().textContent!.trim()).toBe(message);
            expect(trigger().getAttribute('aria-describedby')).toBe(status().id);
            expect(trigger().querySelector('.lib-account-menu__alert')).not.toBeNull();
        });

        it('says so in the open menu, and offers another try that emits signOut', async () => {
            render(h => h.state.set('failed'));
            await openWithKeyboard();

            const header = document.getElementById(panel().getAttribute('aria-describedby')!)!;
            expect(header.textContent).toContain(
                'Sign-out failed. You are still signed in on this browser.',
            );
            expect(itemNames()).toEqual(['Switch account', 'Try signing out again']);
            expect(items()[1].getAttribute('aria-disabled')).toBe('false');

            items()[1].click();
            fixture.detectChanges();
            expect(host.events).toEqual(['sign-out']);
        });

        it('clears once the state is idle again', () => {
            render(h => h.state.set('failed'));
            host.state.set('idle');
            fixture.detectChanges();

            expect(status().textContent!.trim()).toBe('');
            expect(trigger().hasAttribute('aria-describedby')).toBe(false);
            expect(trigger().querySelector('.lib-account-menu__alert')).toBeNull();
        });
    });

    it('takes every label as an input (translations)', async () => {
        const translated = TestBed.createComponent(TranslatedHostComponent);
        document.body.appendChild(translated.nativeElement);
        translated.detectChanges();
        const root = translated.nativeElement as HTMLElement;
        const button = root.querySelector<HTMLButtonElement>('.lib-account-menu__trigger')!;

        expect(button.textContent!.trim()).toBe('Compte');
        expect(button.getAttribute('aria-label')).toBe('Compte');
        expect(root.querySelector('[role="status"]')!.textContent!.trim()).toBe(
            'Toujours connecté sur ce navigateur.',
        );

        button.focus();
        key(button, 'Enter');
        translated.detectChanges();
        await nextFrame();
        translated.detectChanges();

        const menu = document.querySelector<HTMLElement>('.lib-menu-panel')!;
        expect(menu.getAttribute('aria-label')).toBe('Compte');
        expect(menu.textContent).toContain('Connecté en tant que');
        expect(
            Array.from(menu.querySelectorAll('[role="menuitem"]')).map(i => i.textContent!.trim()),
        ).toEqual(['Changer de compte', 'Réessayer de se déconnecter']);
        translated.destroy();
    });
});
