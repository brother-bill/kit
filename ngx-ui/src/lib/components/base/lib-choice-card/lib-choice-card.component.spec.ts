import { Component, signal } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { describe, it, expect } from 'vitest';
import { LIB_CHOICE_CARD } from './lib-choice-card.component';

@Component({
    standalone: true,
    imports: [ReactiveFormsModule, ...LIB_CHOICE_CARD],
    template: `
        <lib-choice-card-group [formControl]="ctrl" aria-label="Goal kind">
            <lib-choice-card value="savings">
                <svg libChoiceCardArt viewBox="0 0 10 10"></svg>
                <span libChoiceCardTitle>Savings</span>
                <span libChoiceCardDescription>Set money aside.</span>
            </lib-choice-card>
            <lib-choice-card value="debt_payoff">
                <span libChoiceCardTitle>Debt payoff</span>
                <span libChoiceCardDescription>Pay a balance down.</span>
            </lib-choice-card>
            <lib-choice-card value="other" [disabled]="otherDisabled()">
                <span libChoiceCardTitle>Other</span>
            </lib-choice-card>
        </lib-choice-card-group>
    `,
})
class ReactiveHostComponent {
    ctrl = new FormControl<string>('savings');
    otherDisabled = signal(true);
}

@Component({
    standalone: true,
    imports: [FormsModule, ...LIB_CHOICE_CARD],
    template: `
        <form>
            <lib-choice-card-group [(ngModel)]="kind" name="kind" aria-labelledby="kind-label">
                <lib-choice-card value="a"><span libChoiceCardTitle>A</span></lib-choice-card>
                <lib-choice-card value="b"><span libChoiceCardTitle>B</span></lib-choice-card>
            </lib-choice-card-group>
            <lib-choice-card-group [(ngModel)]="other" name="other" aria-label="Other">
                <lib-choice-card value="x"><span libChoiceCardTitle>X</span></lib-choice-card>
            </lib-choice-card-group>
        </form>
    `,
})
class TemplateHostComponent {
    kind = 'b';
    other = 'x';
}

describe('LibChoiceCard', () => {
    const make = () => {
        TestBed.configureTestingModule({ imports: [ReactiveHostComponent] });
        const fixture = TestBed.createComponent(ReactiveHostComponent);
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;
        const radios = Array.from(
            host.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
        );
        const cards = Array.from(host.querySelectorAll<HTMLElement>('lib-choice-card'));
        return { fixture, host, radios, cards };
    };

    it('is a named radiogroup of native radios sharing one name', () => {
        const { host, radios } = make();
        const group = host.querySelector('lib-choice-card-group')!;
        expect(group.getAttribute('role')).toBe('radiogroup');
        expect(group.getAttribute('aria-label')).toBe('Goal kind');
        expect(radios).toHaveLength(3);
        const names = new Set(radios.map(r => r.name));
        expect(names.size).toBe(1);
        expect([...names][0]).toMatch(/^lib-choice-card-group-\d+$/);
    });

    it('names each radio by its title and describes it by its description', () => {
        const { host, radios } = make();
        const labelledBy = radios[0].getAttribute('aria-labelledby')!;
        const describedBy = radios[0].getAttribute('aria-describedby')!;
        expect(host.querySelector(`#${labelledBy}`)!.textContent!.trim()).toBe('Savings');
        expect(host.querySelector(`#${describedBy}`)!.textContent!.trim()).toBe(
            'Set money aside.',
        );
    });

    it('hides the art from assistive technology', () => {
        const { host } = make();
        expect(host.querySelector('[libChoiceCardArt]')!.getAttribute('aria-hidden')).toBe('true');
    });

    it('checks the card matching the control value', () => {
        const { radios, cards } = make();
        expect(radios.map(r => r.checked)).toEqual([true, false, false]);
        expect(cards[0].classList).toContain('is-selected');
        expect(cards[1].classList).not.toContain('is-selected');
    });

    it('choosing a card (a click, or the change an arrow key fires) updates the control', () => {
        const { fixture, radios, cards } = make();
        radios[1].click();
        fixture.detectChanges();
        expect(fixture.componentInstance.ctrl.value).toBe('debt_payoff');
        expect(radios.map(r => r.checked)).toEqual([false, true, false]);
        expect(cards[1].classList).toContain('is-selected');
        expect(fixture.componentInstance.ctrl.touched).toBe(false);
        radios[1].dispatchEvent(new FocusEvent('blur'));
        expect(fixture.componentInstance.ctrl.touched).toBe(true);
    });

    it('follows a value written to the control', () => {
        const { fixture, radios } = make();
        fixture.componentInstance.ctrl.setValue('debt_payoff');
        fixture.detectChanges();
        expect(radios.map(r => r.checked)).toEqual([false, true, false]);
    });

    it('a disabled card cannot be chosen', () => {
        const { fixture, radios, cards } = make();
        expect(radios[2].disabled).toBe(true);
        expect(cards[2].classList).toContain('is-disabled');
        radios[2].click();
        fixture.detectChanges();
        expect(fixture.componentInstance.ctrl.value).toBe('savings');
    });

    it('a disabled control disables every card', () => {
        const { fixture, radios } = make();
        fixture.componentInstance.ctrl.disable();
        fixture.detectChanges();
        expect(radios.every(r => r.disabled)).toBe(true);
    });

    it('works with ngModel, and two groups in one form keep separate names', async () => {
        TestBed.configureTestingModule({ imports: [TemplateHostComponent] });
        const fixture = TestBed.createComponent(TemplateHostComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;
        const groups = host.querySelectorAll('lib-choice-card-group');
        const first = Array.from(groups[0].querySelectorAll<HTMLInputElement>('input'));
        const second = groups[1].querySelector<HTMLInputElement>('input')!;
        expect(groups[0].getAttribute('aria-labelledby')).toBe('kind-label');
        expect(first.map(r => r.checked)).toEqual([false, true]);
        expect(second.checked).toBe(true);
        expect(first[0].name).not.toBe(second.name);

        first[0].click();
        fixture.detectChanges();
        expect(fixture.componentInstance.kind).toBe('a');
        // The other group's radio is untouched: a shared name would uncheck it.
        expect(second.checked).toBe(true);
    });
});
