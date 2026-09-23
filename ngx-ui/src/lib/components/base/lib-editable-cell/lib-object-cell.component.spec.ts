import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { LibObjectCellComponent } from './lib-object-cell.component';
import { LibCellEditPanelRegistry } from './lib-cell-edit-panel-registry.service';

/**
 * One cell, one outline. The owner's complaint: arrow keys ringed the payee
 * text, a click ringed the whole cell with the logo, and the pending pill sat
 * outside both. Projected leading/trailing content now lives INSIDE the
 * cell's button, so the button — the one element that takes focus, draws the
 * ring and anchors the editor — is the whole cell.
 */
@Component({
    imports: [LibObjectCellComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @for (id of ids; track id) {
            <div class="cell" [attr.data-id]="id">
                <lib-object-cell
                    label="Payee"
                    [displayText]="'Payee ' + id"
                    [labelSuffix]="id === 1 ? 'pending' : ''"
                    [disabled]="disabled()"
                    [error]="id === 2 ? error() : null"
                    [useBackdrop]="false"
                    (rowClick)="rowClicks.push(id)">
                    <span libCellLeading class="logo-slot"><img alt="" /></span>
                    @if (id === 1) {
                        <span libCellTrailing class="pending-pill">pending</span>
                    }
                    <ng-template #editorTemplate>
                        <button type="button" class="editor-option">Pick</button>
                    </ng-template>
                </lib-object-cell>
            </div>
        }
    `,
})
class HostComponent {
    readonly ids = [1, 2];
    readonly disabled = signal(false);
    readonly error = signal<string | null>(null);
    readonly rowClicks: number[] = [];
}

describe('LibObjectCellComponent', () => {
    let fixture: ComponentFixture<HostComponent>;
    let el: HTMLElement;

    const cell = (id: number) => el.querySelector<HTMLElement>(`.cell[data-id="${id}"]`)!;
    const button = (id: number) => cell(id).querySelector<HTMLButtonElement>('button.lib-object-cell')!;
    const openPanels = () => document.querySelectorAll('.lib-cell-edit-panel');

    const settle = async () => {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };

    beforeEach(async () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        fixture = TestBed.createComponent(HostComponent);
        el = fixture.nativeElement as HTMLElement;
        await settle();
    });

    describe('leading and trailing slots', () => {
        it('project inside the one focusable element, so the ring drawn on it surrounds them', () => {
            const trigger = button(1);

            expect(trigger.contains(cell(1).querySelector('.logo-slot'))).toBe(true);
            expect(trigger.contains(cell(1).querySelector('.pending-pill'))).toBe(true);
            // Nothing else in the cell can take focus and draw a second ring.
            const focusables = cell(1).querySelectorAll('button, [tabindex], input, a[href]');
            expect(Array.from(focusables)).toEqual([trigger]);
        });

        it('keeps the logo first and the pill last around the value', () => {
            const children = Array.from(button(1).children).map(c => c.className);
            const logo = children.indexOf('logo-slot');
            const value = children.findIndex(c => c.includes('cell-value'));
            const pill = children.indexOf('pending-pill');

            expect(logo).toBeGreaterThan(-1);
            expect(logo).toBeLessThan(value);
            expect(value).toBeLessThan(pill);
        });

        it('names what the projected pill says in the accessible name', () => {
            expect(button(1).getAttribute('aria-label')).toBe('Payee: Payee 1, pending. Click to edit.');
            expect(button(2).getAttribute('aria-label')).toBe('Payee: Payee 2. Click to edit.');
        });
    });

    describe('the editor panel', () => {
        it('is anchored to the whole cell — the button that holds the logo', async () => {
            button(1).click();
            await settle();

            const registry = TestBed.inject(LibCellEditPanelRegistry);
            expect(openPanels().length).toBe(1);
            expect(registry.active?.originElement()).toBe(button(1));
        });

        it('closes when another cell opens its editor — one panel at a time', async () => {
            button(1).click();
            await settle();
            expect(button(1).classList).toContain('is-editing');

            button(2).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
            button(2).click();
            await settle();

            expect(button(1).classList).not.toContain('is-editing');
            expect(button(2).classList).toContain('is-editing');
            expect(openPanels().length).toBe(1);
        });

        it('closes on a press outside the cell and its panel', async () => {
            button(1).click();
            await settle();

            document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
            await settle();

            expect(button(1).classList).not.toContain('is-editing');
            expect(openPanels().length).toBe(0);
        });
    });

    describe('disabled', () => {
        it('stays clickable for row selection but never opens the editor', async () => {
            fixture.componentInstance.disabled.set(true);
            await settle();

            // aria-disabled, not native disabled: a disabled button would
            // swallow the click, and the whole cell is this button.
            expect(button(1).disabled).toBe(false);
            expect(button(1).getAttribute('aria-disabled')).toBe('true');

            button(1).click();
            await settle();

            expect(fixture.componentInstance.rowClicks).toEqual([1]);
            expect(button(1).classList).not.toContain('is-editing');
            expect(openPanels().length).toBe(0);
        });
    });
    /**
     * A save that fails after the panel has closed must not fail silently:
     * the cell says so with a glyph, an outline, `aria-invalid` and the
     * reason — which a keyboard user reaches by focusing the cell.
     */
    describe('a failed save', () => {
        const message = "Couldn't save payee. You appear to be offline.";

        it('marks nothing while there is no error', () => {
            expect(button(2).hasAttribute('aria-invalid')).toBe(false);
            expect(button(2).classList).not.toContain('lib-cell-has-error');
            expect(button(2).querySelector('.lib-cell-error-indicator')).toBeNull();
        });

        it('marks the cell invalid, with an icon and the reason as its description', async () => {
            fixture.componentInstance.error.set(message);
            await settle();

            const trigger = button(2);
            expect(trigger.getAttribute('aria-invalid')).toBe('true');
            expect(trigger.classList).toContain('lib-cell-has-error');
            expect(trigger.querySelector('.lib-cell-error-indicator')).not.toBeNull();
            // The reason is the button's description, not only a hover bubble.
            const describedBy = trigger.getAttribute('aria-describedby') ?? '';
            const description = describedBy
                .split(' ')
                .map(id => document.getElementById(id)?.textContent ?? '')
                .join(' ');
            expect(description).toContain(message);
            // Still a focusable, operable button: the error is not a disable.
            expect(trigger.disabled).toBe(false);
            expect(trigger.hasAttribute('aria-disabled')).toBe(false);
            // Only the failing cell is marked.
            expect(button(1).hasAttribute('aria-invalid')).toBe(false);
        });

        it('shows the reason as a tooltip when the cell takes keyboard focus', async () => {
            fixture.componentInstance.error.set(message);
            await settle();

            button(2).focus();
            button(2).dispatchEvent(new FocusEvent('focus'));
            await settle();

            const bubble = document.querySelector('.cdk-overlay-container');
            expect(bubble?.textContent).toContain(message);
        });

        it('clears when the host clears it', async () => {
            fixture.componentInstance.error.set(message);
            await settle();
            fixture.componentInstance.error.set(null);
            await settle();

            expect(button(2).hasAttribute('aria-invalid')).toBe(false);
            expect(button(2).querySelector('.lib-cell-error-indicator')).toBeNull();
        });
    });
});
