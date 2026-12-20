import { Component, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect } from 'vitest';
import {
    LibButtonToggleComponent,
    LibButtonToggleGroupComponent,
} from './lib-button-toggle.component';

@Component({
    standalone: true,
    imports: [ReactiveFormsModule, LibButtonToggleGroupComponent, LibButtonToggleComponent],
    template: `
        <lib-button-toggle-group [formControl]="ctrl">
            <lib-button-toggle value="add">Add</lib-button-toggle>
            <lib-button-toggle value="withdraw">Withdraw</lib-button-toggle>
        </lib-button-toggle-group>
    `,
})
class HostComponent {
    ctrl = new FormControl<string>('add');
}

/** A game-variant group resting out of the tab order, as pmd-online's chat head does. */
@Component({
    standalone: true,
    imports: [ReactiveFormsModule, LibButtonToggleGroupComponent, LibButtonToggleComponent],
    template: `
        <lib-button-toggle-group
            [formControl]="ctrl"
            [variant]="variant()"
            [tabindex]="tabindex()"
            aria-label="Chat channel">
            <lib-button-toggle value="team">Team</lib-button-toggle>
            <lib-button-toggle value="town">Town</lib-button-toggle>
            <lib-button-toggle value="friends">Friends</lib-button-toggle>
        </lib-button-toggle-group>
    `,
})
class GameHostComponent {
    ctrl = new FormControl<string>('team');
    readonly variant = signal<'default' | 'game'>('game');
    readonly tabindex = signal<number | null>(-1);
}

/** The static attribute form a template writes. */
@Component({
    standalone: true,
    imports: [LibButtonToggleGroupComponent, LibButtonToggleComponent],
    template: `
        <lib-button-toggle-group value="team" variant="game" tabindex="-1" aria-label="Chat channel">
            <lib-button-toggle value="team">Team</lib-button-toggle>
            <lib-button-toggle value="town" disabled>Town</lib-button-toggle>
        </lib-button-toggle-group>
    `,
})
class StaticGameHostComponent {}

describe('LibButtonToggle', () => {
    const make = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const buttons = fixture.nativeElement.querySelectorAll(
            '.lib-button-toggle__btn',
        ) as NodeListOf<HTMLButtonElement>;
        return { fixture, buttons };
    };

    it('marks the option matching the control value as selected', () => {
        const { buttons } = make();
        expect(buttons[0].getAttribute('aria-checked')).toBe('true');
        expect(buttons[1].getAttribute('aria-checked')).toBe('false');
    });

    it('clicking an option updates the form control', () => {
        const { fixture, buttons } = make();
        buttons[1].click();
        fixture.detectChanges();
        expect(fixture.componentInstance.ctrl.value).toBe('withdraw');
        expect(buttons[1].getAttribute('aria-checked')).toBe('true');
    });

    const press = (target: HTMLElement, key: string) => {
        target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    };

    it('ArrowRight / ArrowLeft move focus to the adjacent option and select it, wrapping', () => {
        const { fixture, buttons } = make();
        buttons[0].focus();
        press(buttons[0], 'ArrowRight');
        fixture.detectChanges();
        expect(document.activeElement).toBe(buttons[1]);
        expect(fixture.componentInstance.ctrl.value).toBe('withdraw');
        expect(buttons[1].getAttribute('aria-checked')).toBe('true');

        press(buttons[1], 'ArrowRight');
        fixture.detectChanges();
        expect(document.activeElement).toBe(buttons[0]);
        expect(fixture.componentInstance.ctrl.value).toBe('add');

        press(buttons[0], 'ArrowLeft');
        fixture.detectChanges();
        expect(document.activeElement).toBe(buttons[1]);
        expect(fixture.componentInstance.ctrl.value).toBe('withdraw');
    });

    it('Home and End select the first and last option', () => {
        const { fixture, buttons } = make();
        buttons[0].focus();
        press(buttons[0], 'End');
        fixture.detectChanges();
        expect(document.activeElement).toBe(buttons[1]);
        expect(fixture.componentInstance.ctrl.value).toBe('withdraw');
        press(buttons[1], 'Home');
        fixture.detectChanges();
        expect(document.activeElement).toBe(buttons[0]);
        expect(fixture.componentInstance.ctrl.value).toBe('add');
    });

    it('keeps every option a tab stop (no roving tabindex)', () => {
        const { buttons } = make();
        expect(buttons[0].tabIndex).toBe(0);
        expect(buttons[1].tabIndex).toBe(0);
    });

    it('uses role=radiogroup/radio for AT', () => {
        const { fixture, buttons } = make();
        const group = fixture.nativeElement.querySelector('lib-button-toggle-group');
        expect(group.getAttribute('role')).toBe('radiogroup');
        expect(buttons[0].getAttribute('role')).toBe('radio');
    });

    it('is the default variant unless told otherwise', () => {
        const { fixture } = make();
        const group: HTMLElement = fixture.nativeElement.querySelector('lib-button-toggle-group');
        expect(group.classList).toContain('lib-button-toggle-group');
        expect(group.classList).not.toContain('lib-button-toggle-group--game');
    });

    it('leaves the group itself out of focus, with or without a tabindex', () => {
        const { fixture } = make();
        const group: HTMLElement = fixture.nativeElement.querySelector('lib-button-toggle-group');
        expect(group.hasAttribute('tabindex')).toBe(false);
    });

    describe('variant="game" with tabindex', () => {
        const makeGame = () => {
            TestBed.configureTestingModule({ imports: [GameHostComponent] });
            const fixture = TestBed.createComponent(GameHostComponent);
            fixture.detectChanges();
            const group: HTMLElement = fixture.nativeElement.querySelector('lib-button-toggle-group');
            const buttons = fixture.nativeElement.querySelectorAll(
                '.lib-button-toggle__btn',
            ) as NodeListOf<HTMLButtonElement>;
            return { fixture, group, buttons };
        };

        it('puts the game variant class on the group, and takes it off again', () => {
            const { fixture, group } = makeGame();
            expect(group.classList).toContain('lib-button-toggle-group--game');
            fixture.componentInstance.variant.set('default');
            fixture.detectChanges();
            expect(group.classList).not.toContain('lib-button-toggle-group--game');
        });

        it('gives the tabindex to every option and none to the group', () => {
            const { group, buttons } = makeGame();
            expect(buttons).toHaveLength(3);
            for (const button of Array.from(buttons)) {
                expect(button.getAttribute('tabindex')).toBe('-1');
                expect(button.tabIndex).toBe(-1);
            }
            expect(group.hasAttribute('tabindex')).toBe(false);
        });

        it('follows a changed tabindex, and unset restores the native tab stop', () => {
            const { fixture, buttons } = makeGame();
            fixture.componentInstance.tabindex.set(0);
            fixture.detectChanges();
            expect(Array.from(buttons).map(b => b.getAttribute('tabindex'))).toEqual(['0', '0', '0']);
            fixture.componentInstance.tabindex.set(null);
            fixture.detectChanges();
            for (const button of Array.from(buttons)) {
                expect(button.hasAttribute('tabindex')).toBe(false);
                expect(button.tabIndex).toBe(0);
            }
        });

        it('takes the static attribute form, on the options and not the group', () => {
            TestBed.configureTestingModule({ imports: [StaticGameHostComponent] });
            const fixture = TestBed.createComponent(StaticGameHostComponent);
            fixture.detectChanges();
            const group: HTMLElement = fixture.nativeElement.querySelector('lib-button-toggle-group');
            const buttons = fixture.nativeElement.querySelectorAll('.lib-button-toggle__btn') as NodeListOf<HTMLButtonElement>;
            expect(group.classList).toContain('lib-button-toggle-group--game');
            expect(group.hasAttribute('tabindex')).toBe(false);
            expect(Array.from(buttons).map(b => b.tabIndex)).toEqual([-1, -1]);
        });

        it('arrows still move focus and the selection at tabindex -1, wrapping', () => {
            const { fixture, buttons } = makeGame();
            buttons[0].focus();
            expect(document.activeElement).toBe(buttons[0]);
            press(buttons[0], 'ArrowRight');
            fixture.detectChanges();
            expect(document.activeElement).toBe(buttons[1]);
            expect(fixture.componentInstance.ctrl.value).toBe('town');
            expect(buttons[1].getAttribute('aria-checked')).toBe('true');

            press(buttons[1], 'End');
            fixture.detectChanges();
            expect(document.activeElement).toBe(buttons[2]);
            expect(fixture.componentInstance.ctrl.value).toBe('friends');

            press(buttons[2], 'ArrowRight');
            fixture.detectChanges();
            expect(document.activeElement).toBe(buttons[0]);
            expect(fixture.componentInstance.ctrl.value).toBe('team');

            press(buttons[0], 'ArrowLeft');
            fixture.detectChanges();
            expect(document.activeElement).toBe(buttons[2]);
            expect(fixture.componentInstance.ctrl.value).toBe('friends');
            // Moving the selection does not put the options back in the tab order.
            expect(Array.from(buttons).map(b => b.tabIndex)).toEqual([-1, -1, -1]);
        });

        // jsdom does not turn Enter or Space on a button into a click, as a
        // browser does; the Game story's play function presses the real keys.
        // Here: the group leaves both keys to the native button (it does not
        // cancel them), and the click the browser then fires selects.
        it('leaves Enter and Space to the native button, whose click selects', () => {
            const { fixture, buttons } = makeGame();
            buttons[1].focus();
            for (const key of ['Enter', ' ']) {
                const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
                buttons[1].dispatchEvent(event);
                expect(event.defaultPrevented).toBe(false);
            }
            expect(buttons[1].tagName).toBe('BUTTON');
            expect(buttons[1].disabled).toBe(false);
            buttons[1].click();
            fixture.detectChanges();
            expect(fixture.componentInstance.ctrl.value).toBe('town');
            expect(buttons[1].getAttribute('aria-checked')).toBe('true');
            expect(document.activeElement).toBe(buttons[1]);
        });
    });
});
