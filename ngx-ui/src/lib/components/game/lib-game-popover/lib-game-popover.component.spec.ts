import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type LibGamePopoverAnchor, LibGamePopoverComponent } from './lib-game-popover.component';

@Component({
    standalone: true,
    imports: [LibGamePopoverComponent],
    template: `
        <button class="opener" type="button">Open</button>
        <button class="elsewhere" type="button">Elsewhere</button>
        <div class="stage" style="position: relative">
            @if (open()) {
                <lib-game-popover
                    [anchor]="anchor()"
                    ariaLabelledby="card-name"
                    [focusOnOpen]="focusOnOpen()"
                    [restoreFocus]="restoreFocus()"
                    (dismiss)="dismissed = dismissed + 1">
                    <h2 id="card-name">Ember</h2>
                    <p>Explorer rank: Gold</p>
                    @if (withControls()) {
                        <button class="hidden-control" type="button" hidden>Hidden</button>
                        <button class="disabled-control" type="button" disabled>Trade</button>
                        <button class="first-control" type="button">Invite</button>
                        <button class="second-control" type="button">Spar</button>
                    }
                </lib-game-popover>
            }
        </div>
    `,
})
class HostComponent {
    readonly open = signal(false);
    readonly anchor = signal<LibGamePopoverAnchor | null>(null);
    readonly focusOnOpen = signal(false);
    readonly restoreFocus = signal(true);
    readonly withControls = signal(true);
    dismissed = 0;
}

/** Captures the observer the popover creates, so a spec can report a resize. */
class FakeResizeObserver {
    static last: FakeResizeObserver | null = null;
    readonly observed = new Set<Element>();
    constructor(private readonly callback: ResizeObserverCallback) {
        FakeResizeObserver.last = this;
    }
    observe(el: Element): void {
        this.observed.add(el);
    }
    unobserve(el: Element): void {
        this.observed.delete(el);
    }
    disconnect(): void {
        this.observed.clear();
    }
    report(): void {
        this.callback([], this as unknown as ResizeObserver);
    }
}

describe('LibGamePopoverComponent', () => {
    let fixture: ComponentFixture<HostComponent>;
    let host: HostComponent;
    let root: HTMLElement;

    /** jsdom lays nothing out: the card's size and its stage's box, as a browser would measure them. */
    const layout = { card: { width: 100, height: 50 }, stage: { width: 400, height: 300 } };

    const card = () => root.querySelector('lib-game-popover') as HTMLElement | null;
    const stage = () => root.querySelector('.stage') as HTMLElement;
    const button = (cls: string) => root.querySelector<HTMLButtonElement>(`.${cls}`)!;
    const popover = () =>
        fixture.debugElement.query(d => d.name === 'lib-game-popover').componentInstance as LibGamePopoverComponent;
    const key = (target: Element, k: string, init: KeyboardEventInit = {}) => {
        const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
        target.dispatchEvent(event);
        return event;
    };

    async function settle(): Promise<void> {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    async function open(): Promise<void> {
        host.open.set(true);
        await settle();
    }

    beforeEach(async () => {
        const isCard = (el: HTMLElement) => el.localName === 'lib-game-popover';
        const isStage = (el: HTMLElement) => el.classList.contains('stage');
        vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) {
            return this.parentElement?.closest('.stage') ?? null;
        });
        vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
            return isCard(this) ? layout.card.width : 0;
        });
        vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
            return isCard(this) ? layout.card.height : 0;
        });
        vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
            return this instanceof HTMLElement && isStage(this) ? layout.stage.width : 0;
        });
        vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) {
            return this instanceof HTMLElement && isStage(this) ? layout.stage.height : 0;
        });

        fixture = TestBed.createComponent(HostComponent);
        host = fixture.componentInstance;
        root = fixture.nativeElement as HTMLElement;
        document.body.appendChild(root);
        await settle();
    });

    afterEach(() => {
        root.remove();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        layout.card = { width: 100, height: 50 };
    });

    describe('dialog semantics', () => {
        it('is a non-modal dialog named by its heading, focusable as a whole', async () => {
            await open();
            expect(card()!.getAttribute('role')).toBe('dialog');
            expect(card()!.hasAttribute('aria-modal')).toBe(false);
            expect(card()!.getAttribute('aria-labelledby')).toBe('card-name');
            expect(card()!.hasAttribute('aria-label')).toBe(false);
            expect(card()!.getAttribute('tabindex')).toBe('-1');
            expect(card()!.textContent).toContain('Explorer rank: Gold');
        });
    });

    describe('placement', () => {
        it('stays in flow without an anchor', async () => {
            await open();
            expect(card()!.classList).not.toContain('lib-game-popover--anchored');
            expect(card()!.style.top).toBe('');
            expect(card()!.style.visibility).toBe('');
        });

        it('sits centred above a point, a gap clear of it', async () => {
            host.anchor.set({ x: 200, y: 150 });
            await open();
            expect(card()!.classList).toContain('lib-game-popover--anchored');
            expect(card()!.style.left).toBe('150px');
            expect(card()!.style.top).toBe('92px');
            expect(card()!.dataset['side']).toBe('above');
            expect(card()!.style.visibility).toBe('');
        });

        it('flips below a box when there is no room above, clear of the box', async () => {
            host.anchor.set({ left: 180, top: 20, right: 220, bottom: 60 });
            await open();
            expect(card()!.style.left).toBe('150px');
            expect(card()!.style.top).toBe('68px');
            expect(card()!.dataset['side']).toBe('below');
        });

        it('clamps inside its offset parent at either edge', async () => {
            host.anchor.set({ x: 10, y: 150 });
            await open();
            expect(card()!.style.left).toBe('0px');

            host.anchor.set({ x: 395, y: 150 });
            await settle();
            expect(card()!.style.left).toBe('300px');
            expect(card()!.dataset['side']).toBe('above');
        });

        it('is re-placed when the anchor moves', async () => {
            host.anchor.set({ x: 200, y: 150 });
            await open();
            host.anchor.set({ x: 100, y: 200 });
            await settle();
            expect(card()!.style.left).toBe('50px');
            expect(card()!.style.top).toBe('142px');
        });

        it('is re-placed when it or its parent resizes', async () => {
            vi.stubGlobal('ResizeObserver', FakeResizeObserver);
            host.anchor.set({ x: 200, y: 150 });
            await open();
            const observer = FakeResizeObserver.last!;
            expect(observer.observed.has(card()!)).toBe(true);
            expect(observer.observed.has(stage())).toBe(true);

            // Longer content at a larger font: a taller, wider card.
            layout.card = { width: 200, height: 120 };
            observer.report();
            await settle();
            expect(card()!.style.left).toBe('100px');
            expect(card()!.style.top).toBe('22px');
            expect(card()!.dataset['side']).toBe('above');
        });
    });

    describe('dismissal', () => {
        it('emits dismiss on Escape and consumes it, but not with a modifier', async () => {
            await open();
            const outer = vi.fn();
            root.addEventListener('keydown', outer);

            const plain = key(button('first-control'), 'Escape');
            expect(host.dismissed).toBe(1);
            expect(plain.defaultPrevented).toBe(true);
            expect(outer).not.toHaveBeenCalled();

            key(button('first-control'), 'Escape', { shiftKey: true });
            key(button('first-control'), 'Enter');
            expect(host.dismissed).toBe(1);
            expect(outer).toHaveBeenCalledTimes(2);
        });

        it('emits dismiss from code, for a host wiring the pad', async () => {
            await open();
            popover().dismiss();
            expect(host.dismissed).toBe(1);
        });
    });

    describe('focus', () => {
        it('leaves focus where it was by default', async () => {
            button('opener').focus();
            await open();
            expect(document.activeElement).toBe(button('opener'));
        });

        it('moves to the first control on open when asked, past hidden and disabled ones', async () => {
            host.focusOnOpen.set(true);
            button('opener').focus();
            await open();
            expect(document.activeElement).toBe(button('first-control'));
        });

        it('waits for an anchored card to be placed before moving in', async () => {
            host.focusOnOpen.set(true);
            host.anchor.set({ x: 200, y: 150 });
            // A browser does not focus inside a visibility: hidden card (jsdom
            // does), so the card must already be shown when focus() is called:
            // pmd-online's own card opened from a menu with focus nowhere.
            const shownAtFocus: string[] = [];
            const focus = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement) {
                if (this.classList.contains('first-control')) shownAtFocus.push(card()?.style.visibility ?? 'gone');
                focus.mockRestore();
                this.focus();
            });
            await open();
            expect(shownAtFocus).toEqual(['']);
            expect(card()!.style.visibility).toBe('');
            expect(document.activeElement).toBe(button('first-control'));
        });

        it('focuses the card itself when it holds no control', async () => {
            host.focusOnOpen.set(true);
            host.withControls.set(false);
            await open();
            expect(document.activeElement).toBe(card());
        });

        it('returns to the opener on close', async () => {
            host.focusOnOpen.set(true);
            button('opener').focus();
            await open();
            button('second-control').focus();

            host.open.set(false);
            await settle();
            expect(card()).toBeNull();
            expect(document.activeElement).toBe(button('opener'));
        });

        it('leaves focus the player took elsewhere', async () => {
            host.focusOnOpen.set(true);
            button('opener').focus();
            await open();
            button('elsewhere').focus();

            host.open.set(false);
            await settle();
            expect(document.activeElement).toBe(button('elsewhere'));
        });

        it('does not return focus with restoreFocus off', async () => {
            host.focusOnOpen.set(true);
            host.restoreFocus.set(false);
            button('opener').focus();
            await open();

            host.open.set(false);
            await settle();
            expect(document.activeElement).not.toBe(button('opener'));
        });
    });
});
