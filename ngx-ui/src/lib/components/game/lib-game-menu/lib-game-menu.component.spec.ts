import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { config as rxjsConfig } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pressActivationKey } from '../../../a11y/lib-key-activation';
import { LibGamepadService } from '../../../services/gamepad/lib-gamepad.service';
import { LibGamepadButton } from '../../../services/gamepad/lib-gamepad.types';
import { LibGameMenuComponent } from './lib-game-menu.component';
import { LibGameMenuRowDirective } from './lib-game-menu-row.directive';
import type { LibGameMenuOption, LibGameMenuSelectEvent } from './lib-game-menu.types';
import { LIB_GAME_MENU_ACTIONS } from './lib-game-menu.types';

const OPTIONS: LibGameMenuOption<{ count: number }>[] = [
    { label: 'Oran Berry', value: { count: 3 } },
    { label: 'Max Elixir', value: { count: 1 } },
    { label: 'Sticky Orb', value: { count: 1 }, refused: true, ariaLabel: 'Sticky Orb, stuck' },
    { label: 'Gone', value: { count: 0 }, disabled: true },
];

@Component({
    standalone: true,
    imports: [LibGameMenuComponent, LibGameMenuRowDirective],
    template: `
        <lib-game-menu
            [options]="options"
            [crossAxisNav]="crossAxis()"
            [activeDescribedBy]="describedBy()"
            [gamepadEnabled]="false"
            [soundsEnabled]="false"
            [(activeIndex)]="active"
            (selected)="picks.push($event)">
            @if (rich()) {
                <ng-template [libGameMenuRow]="options" let-row let-i="index">
                    <span class="name">{{ row.label }}</span>
                    <span class="count">x{{ row.value?.count }}#{{ i }}</span>
                </ng-template>
            }
        </lib-game-menu>
    `,
})
class HostComponent {
    readonly options = OPTIONS;
    readonly crossAxis = signal(true);
    readonly rich = signal(true);
    readonly describedBy = signal<string | null>(null);
    active = 0;
    readonly picks: LibGameMenuSelectEvent<{ count: number }>[] = [];
}

async function setup(init: (host: HostComponent) => void = () => undefined) {
    const fixture = TestBed.createComponent(HostComponent);
    init(fixture.componentInstance);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.resolve();
    const root = fixture.nativeElement as HTMLElement;
    const rows = () => Array.from(root.querySelectorAll<HTMLElement>('.lib-game-menu-item'));
    const menu = fixture.debugElement.children[0].componentInstance as LibGameMenuComponent;
    const settle = async () => {
        fixture.detectChanges();
        await fixture.whenStable();
        await Promise.resolve();
    };
    return { fixture, host: fixture.componentInstance, rows, menu, settle };
}

const key = (target: HTMLElement, k: string) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

describe('LibGameMenuComponent', () => {
    it('stamps a row template into every row, with the option and its index', async () => {
        const { rows } = await setup();
        expect(rows()[0].querySelector('.name')?.textContent).toBe('Oran Berry');
        expect(rows()[1].querySelector('.count')?.textContent).toBe('x1#1');
        expect(rows()[0].querySelector('.lib-game-menu-item-label')).toBeNull();
    });

    it('falls back to the label without a row template', async () => {
        const { rows } = await setup(host => host.rich.set(false));
        expect(rows()[0].querySelector('.lib-game-menu-item-label')?.textContent).toBe('Oran Berry');
    });

    it('names a row by its ariaLabel when it has one', async () => {
        const { rows } = await setup();
        expect(rows()[2].getAttribute('aria-label')).toBe('Sticky Orb, stuck');
        expect(rows()[0].hasAttribute('aria-label')).toBe(false);
    });

    it('describes the active row, and only it, by activeDescribedBy', async () => {
        const { rows, host, settle } = await setup(h => h.describedBy.set('item-box'));
        const described = () => rows().map(row => row.getAttribute('aria-describedby'));
        expect(described()).toEqual(['item-box', null, null, null]);

        // It follows the cursor, onto a refused row too
        key(rows()[0], 'ArrowDown');
        await settle();
        expect(described()).toEqual([null, 'item-box', null, null]);
        key(rows()[1], 'ArrowDown');
        await settle();
        expect(described()).toEqual([null, null, 'item-box', null]);

        // No description to point at: no attribute, never an empty one
        host.describedBy.set('');
        await settle();
        expect(described()).toEqual([null, null, null, null]);
    });

    it('sets no aria-describedby by default', async () => {
        const { rows } = await setup();
        expect(rows().some(row => row.hasAttribute('aria-describedby'))).toBe(false);
    });

    it('passes a refused row on, aria-disabled, while a disabled row is swallowed', async () => {
        const { rows, host } = await setup();
        expect(rows()[2].getAttribute('aria-disabled')).toBe('true');
        rows()[2].click();
        rows()[3].click();
        expect(host.picks.map(p => p.index)).toEqual([2]);
        expect(host.picks[0].option.refused).toBe(true);
    });

    it('moves the pattern with a cursor set from outside, so the next arrow steps from there', async () => {
        const { rows, host, settle } = await setup();
        host.active = 2;
        await settle();
        await settle(); // the focus lands in a microtask; the tabindex renders after
        expect(document.activeElement).toBe(rows()[2]);
        expect(rows()[2].getAttribute('tabindex')).toBe('0');
        key(rows()[2], 'ArrowDown');
        await settle();
        expect(document.activeElement).toBe(rows()[3]);
        expect(host.active).toBe(3);
    });

    it('leaves left/right alone with crossAxisNav off', async () => {
        const { rows, host, settle } = await setup(h => h.crossAxis.set(false));
        let reached = false;
        const listener = () => (reached = true);
        document.addEventListener('keydown', listener);
        key(rows()[0], 'ArrowRight');
        await settle();
        document.removeEventListener('keydown', listener);
        expect(host.active).toBe(0);
        expect(reached).toBe(true);
    });

    // Owner, 2026-11-06: Enter pressed a row and Space did nothing, because
    // the listbox's typeahead cancelled the Space keydown and a cancelled
    // keydown is a button the browser never clicks.
    it('presses the focused row on Space as on Enter, by the native button rule', async () => {
        const { rows, host, settle } = await setup();
        rows()[1].focus();
        expect(pressActivationKey(rows()[1], ' ')).toBe(true);
        await settle();
        expect(pressActivationKey(rows()[1], 'Enter')).toBe(true);
        expect(host.picks.map(p => p.index)).toEqual([1, 1]);
    });

    it('still hands a Space typed mid-search to the typeahead', async () => {
        const { rows, host, settle } = await setup();
        rows()[0].focus();
        key(rows()[0], 'm');
        await settle();
        const focused = document.activeElement as HTMLElement;
        expect(focused).toBe(rows()[1]);
        expect(pressActivationKey(focused, ' ')).toBe(false);
        expect(host.picks).toEqual([]);
    });

    it('steps on right with crossAxisNav on (the default)', async () => {
        const { rows, host, settle } = await setup();
        key(rows()[0], 'ArrowRight');
        await settle();
        expect(host.active).toBe(1);
    });
});

@Component({
    standalone: true,
    imports: [LibGameMenuComponent],
    template: `
        <lib-game-menu
            [options]="options"
            [gamepadEnabled]="false"
            [soundsEnabled]="false"
            [followCursor]="true"
            [(activeIndex)]="active"
            [(chosenIndex)]="chosen" />
    `,
})
class RadioHostComponent {
    readonly options: LibGameMenuOption[] = [{ label: 'Follow' }, { label: 'Wait' }, { label: 'Scout' }];
    active = 1;
    chosen: number | null = 1;
}

describe('LibGameMenuComponent — a radio-style list', () => {
    async function radio() {
        const fixture = TestBed.createComponent(RadioHostComponent);
        document.body.appendChild(fixture.nativeElement as HTMLElement);
        const settle = async () => {
            fixture.detectChanges();
            await fixture.whenStable();
            await Promise.resolve();
            fixture.detectChanges();
        };
        await settle();
        const rows = () =>
            Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.lib-game-menu-item'));
        return { host: fixture.componentInstance, rows, settle };
    }

    it('marks the standing choice aria-selected, apart from the cursor', async () => {
        const { rows } = await radio();
        expect(rows().map(r => r.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false']);
    });

    it('chooses on a keyboard step, the radio read', async () => {
        const { rows, host, settle } = await radio();
        key(rows()[1], 'ArrowDown');
        await settle();
        expect(host.active).toBe(2);
        expect(host.chosen).toBe(2);
        expect(rows()[2].getAttribute('aria-selected')).toBe('true');
    });

    it('moves only the cursor on a hover, and chooses on the click', async () => {
        const { rows, host, settle } = await radio();
        rows()[0].dispatchEvent(new MouseEvent('mouseenter'));
        await settle();
        expect(host.active).toBe(0);
        expect(host.chosen).toBe(1);
        rows()[0].click();
        await settle();
        expect(host.chosen).toBe(0);
    });
});

@Component({
    standalone: true,
    imports: [LibGameMenuComponent],
    template: `
        <lib-game-menu
            [options]="options()"
            [soundsEnabled]="false"
            [(activeIndex)]="active"
            (selected)="picks.push($event.option.label)" />
    `,
})
class PadHostComponent {
    readonly options = signal<LibGameMenuOption[]>([{ label: 'Fight' }, { label: 'Bag' }, { label: 'Run' }]);
    active = 0;
    readonly picks: string[] = [];
}

describe('LibGameMenuComponent — on a pad', () => {
    afterEach(() => {
        vi.useRealTimers();
        rxjsConfig.onUnhandledError = null;
    });

    /**
     * What a button-event subscriber threw. RxJS does not throw it into the
     * press: it reports it to the global handler from a timeout, so read
     * them through `thrown()`, which lets that timeout run first.
     */
    function watchSubscriberErrors(): { thrown: () => Promise<unknown[]> } {
        const errors: unknown[] = [];
        rxjsConfig.onUnhandledError = error => errors.push(error);
        return {
            thrown: async () => {
                await new Promise(resolve => setTimeout(resolve));
                return errors;
            },
        };
    }

    async function padMenu() {
        const pad = TestBed.inject(LibGamepadService);
        const fixture = TestBed.createComponent(PadHostComponent);
        document.body.appendChild(fixture.nativeElement as HTMLElement);
        const settle = async () => {
            fixture.detectChanges();
            await fixture.whenStable();
            await Promise.resolve();
        };
        await settle();
        return { pad, fixture, host: fixture.componentInstance, settle };
    }

    const press = (pad: LibGamepadService, button: number) => {
        pad.setVirtualButton(button, true);
        pad.setVirtualButton(button, false);
    };

    it('picks the cursor row on A', async () => {
        const { pad, host } = await padMenu();
        press(pad, LibGamepadButton.A);
        expect(host.picks).toEqual(['Fight']);
    });

    it('ignores an A held from before it mounted until it is let go and pressed again', async () => {
        vi.useFakeTimers();
        const pad = TestBed.inject(LibGamepadService);
        // The screen before (an earlier menu) left confirm registered, and
        // the A that closed it is still down as this menu opens.
        pad.registerAction(LIB_GAME_MENU_ACTIONS.CONFIRM, { gamepad: { buttons: [LibGamepadButton.A] } });
        pad.setVirtualButton(LibGamepadButton.A, true);
        const fixture = TestBed.createComponent(PadHostComponent);
        fixture.detectChanges();
        const host = fixture.componentInstance;
        // Without the grace, the held A auto-repeats (250ms) and picks row 0.
        vi.advanceTimersByTime(1000);
        pad.setVirtualButton(LibGamepadButton.A, false);
        expect(host.picks).toEqual([]);
        press(pad, LibGamepadButton.A);
        expect(host.picks).toEqual(['Fight']);
    });

    it('re-arms the grace when its options are swapped, so a held A does not repeat into them', async () => {
        const { pad, host, fixture } = await padMenu();
        vi.useFakeTimers();
        // The A picks, the host answers with the next question's options,
        // and the A is still down when they arrive.
        pad.setVirtualButton(LibGamepadButton.A, true);
        expect(host.picks).toEqual(['Fight']);
        host.options.set([{ label: 'Yes' }, { label: 'No' }]);
        fixture.detectChanges();
        // Without the grace, the held A auto-repeats (250ms) and picks "Yes".
        vi.advanceTimersByTime(1000);
        pad.setVirtualButton(LibGamepadButton.A, false);
        expect(host.picks).toEqual(['Fight']);
        press(pad, LibGamepadButton.A);
        expect(host.picks).toEqual(['Fight', 'Yes']);
    });

    it('ignores a press that reaches it before its inputs are bound, and answers once they are', async () => {
        const pad = TestBed.inject(LibGamepadService);
        const { thrown } = watchSubscriberErrors();
        // Constructed (so subscribed, with confirm registered), never checked:
        // [options] is not bound yet.
        const fixture = TestBed.createComponent(LibGameMenuComponent<string>);
        const picks: string[] = [];
        fixture.componentInstance.selected.subscribe(event => picks.push(event.option.label));
        press(pad, LibGamepadButton.A);
        expect(picks).toEqual([]);

        // Bound before anything awaits: a zoneless fixture checks itself.
        fixture.componentRef.setInput('options', [{ label: 'Fight' }, { label: 'Bag' }]);
        fixture.componentRef.setInput('soundsEnabled', false);
        expect(await thrown()).toEqual([]);
        fixture.detectChanges();
        press(pad, LibGamepadButton.A);
        expect(await thrown()).toEqual([]);
        expect(picks).toEqual(['Fight']);
    });

    it('does not pick on the press whose subscriber opened it (NG0950 options)', async () => {
        const pad = TestBed.inject(LibGamepadService);
        const { thrown } = watchSubscriberErrors();
        // A screen action on A, registered before any menu: its subscriber
        // opens a menu synchronously, as a dialog does. The menu registers
        // confirm on A mid-press, and the press loop still reaches it.
        pad.registerAction('test.open', { gamepad: { buttons: [LibGamepadButton.A] } });
        let opened: ReturnType<typeof TestBed.createComponent<PadHostComponent>> | undefined;
        pad.onAction('test.open').subscribe(() => {
            opened ??= TestBed.createComponent(PadHostComponent);
        });
        press(pad, LibGamepadButton.A);
        expect(opened).toBeDefined();
        expect(await thrown()).toEqual([]);
        expect(opened?.componentInstance.picks).toEqual([]);

        opened?.detectChanges();
        press(pad, LibGamepadButton.A);
        expect(await thrown()).toEqual([]);
        expect(opened?.componentInstance.picks).toEqual(['Fight']);
    });

    it('moves the cursor with the left stick, like the d-pad', async () => {
        const { pad, host, settle } = await padMenu();
        pad.setVirtualStick(0, 0.9);
        pad.setVirtualStick(0, 0);
        await settle();
        expect(host.active).toBe(1);
        pad.setVirtualStick(0, 0.9);
        pad.setVirtualStick(0, 0);
        await settle();
        expect(host.active).toBe(2);
        pad.setVirtualStick(0, -0.9);
        pad.setVirtualStick(0, 0);
        await settle();
        expect(host.active).toBe(1);
        press(pad, LibGamepadButton.DPAD_DOWN);
        await settle();
        expect(host.active).toBe(2);
    });
});
