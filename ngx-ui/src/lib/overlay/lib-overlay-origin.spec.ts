import { Component, type Type } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    LibAutocompleteComponent,
    LibAutocompleteOptionComponent,
    LibAutocompleteTriggerDirective,
} from '../components/base/lib-autocomplete/lib-autocomplete.component';
import { LibDatepickerComponent } from '../components/base/lib-datepicker/lib-datepicker.component';
import { LibDatepickerInputDirective } from '../components/base/lib-datepicker/lib-datepicker-input.directive';
import { LibFormFieldComponent } from '../components/base/lib-form-field/lib-form-field.component';
import {
    LibLabelComponent,
    LibPrefixDirective,
} from '../components/base/lib-form-field/lib-form-field-parts';
import { LibInputDirective } from '../components/base/lib-form-field/lib-input.directive';
import { LibOptionComponent } from '../components/base/lib-select/lib-option.component';
import { LibSelectComponent } from '../components/base/lib-select/lib-select.component';

/*
 * The owner-reported bug: panels opened from inside a lib-form-field were
 * anchored to the inset control, so they started right of the outlined box
 * (box padding + prefix + gap) and ended short of its right border. They must
 * be positioned and sized from the box (LIB_OVERLAY_ORIGIN).
 *
 * jsdom has no layout, so the box and the control get stubbed rects that
 * differ in every dimension CDK reads. CDK derives the pane's `top` from the
 * origin's bottom edge and its (min-)width from the origin's width, so those
 * two styles identify which element the pane was built from. (Its horizontal
 * offset is written against jsdom's zero-width viewport and is not a useful
 * assertion; the left-edge check lives in the Storybook/Playwright recipe —
 * see the handoff for the manual measurement.)
 */
const BOX = { left: 100, top: 100, width: 400, height: 48 };
const CONTROL = { left: 140, top: 108, width: 348, height: 32 };

function stubRect(el: Element, r: typeof BOX): void {
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
        ...r,
        x: r.left,
        y: r.top,
        right: r.left + r.width,
        bottom: r.top + r.height,
        toJSON: () => ({}),
    } as DOMRect);
}

async function openInField<T>(
    host: Type<T>,
    control: string,
    open: (fixture: ComponentFixture<T>) => void,
): Promise<ComponentFixture<T>> {
    TestBed.configureTestingModule({ imports: [host] });
    const fixture = TestBed.createComponent(host);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    stubRect(el.querySelector('.lib-form-field__box')!, BOX);
    stubRect(el.querySelector(control)!, CONTROL);
    open(fixture);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
}

function paneOf(selector: string): HTMLElement {
    return document.querySelector(selector)!.closest('.cdk-overlay-pane') as HTMLElement;
}

@Component({
    standalone: true,
    imports: [LibFormFieldComponent, LibLabelComponent, LibPrefixDirective, LibSelectComponent, LibOptionComponent],
    template: `
        <lib-form-field>
            <span libPrefix>$</span>
            <lib-label>Account</lib-label>
            <lib-select>
                <lib-option [value]="1">One</lib-option>
            </lib-select>
        </lib-form-field>
    `,
})
class SelectHostComponent {}

@Component({
    standalone: true,
    imports: [
        LibFormFieldComponent,
        LibLabelComponent,
        LibPrefixDirective,
        LibInputDirective,
        LibAutocompleteComponent,
        LibAutocompleteOptionComponent,
        LibAutocompleteTriggerDirective,
    ],
    template: `
        <lib-form-field>
            <span libPrefix>@</span>
            <lib-label>Payee</lib-label>
            <input libInput [libAutocomplete]="auto" />
        </lib-form-field>
        <lib-autocomplete #auto>
            <lib-autocomplete-option value="Alpha">Alpha</lib-autocomplete-option>
        </lib-autocomplete>
    `,
})
class AutocompleteHostComponent {}

@Component({
    standalone: true,
    imports: [
        LibFormFieldComponent,
        LibLabelComponent,
        LibPrefixDirective,
        LibInputDirective,
        LibDatepickerInputDirective,
        LibDatepickerComponent,
    ],
    template: `
        <lib-form-field>
            <span libPrefix>#</span>
            <lib-label>Date</lib-label>
            <input libInput [libDatepicker]="picker" />
        </lib-form-field>
        <lib-datepicker #picker />
    `,
})
class DatepickerHostComponent {}

describe('panels opened from a lib-form-field anchor to its outlined box', () => {
    let fixture: ComponentFixture<unknown> | undefined;
    afterEach(() => {
        fixture?.destroy();
        fixture = undefined;
    });

    it('lib-select', async () => {
        fixture = await openInField(SelectHostComponent, 'lib-select', f =>
            (f.nativeElement.querySelector('.lib-select__trigger') as HTMLInputElement).click(),
        );
        const pane = paneOf('.lib-select__panel');
        expect(pane.style.width).toBe('400px'); // box width, not the control's 348px
        expect(pane.style.top).toBe('148px'); // box bottom, not the control's 140px
    });

    it('lib-autocomplete', async () => {
        fixture = await openInField(AutocompleteHostComponent, 'input', f =>
            (f.nativeElement.querySelector('input') as HTMLInputElement).dispatchEvent(
                new Event('focus'),
            ),
        );
        const pane = paneOf('.lib-autocomplete-panel');
        expect(pane.style.width).toBe('400px');
        expect(pane.style.top).toBe('148px');
    });

    it('lib-datepicker (at least the box width — never narrower than the calendar)', async () => {
        fixture = await openInField(DatepickerHostComponent, 'input', f =>
            f.debugElement
                .query(de => de.name === 'lib-datepicker')
                .injector.get(LibDatepickerComponent)
                .open(),
        );
        const pane = paneOf('.lib-datepicker-panel');
        expect(pane.style.minWidth).toBe('400px');
        expect(pane.style.top).toBe('148px');
    });
});

@Component({
    standalone: true,
    imports: [LibSelectComponent, LibOptionComponent],
    template: `
        <lib-select aria-label="Account">
            <lib-option [value]="1">One</lib-option>
        </lib-select>
    `,
})
class BareSelectHostComponent {}

describe('panels opened outside a lib-form-field', () => {
    it('anchor to the control itself', async () => {
        TestBed.configureTestingModule({ imports: [BareSelectHostComponent] });
        const fixture = TestBed.createComponent(BareSelectHostComponent);
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        stubRect(el.querySelector('lib-select')!, CONTROL);
        (el.querySelector('.lib-select__trigger') as HTMLInputElement).click();
        fixture.detectChanges();
        await fixture.whenStable();

        const pane = paneOf('.lib-select__panel');
        expect(pane.style.width).toBe('348px');
        expect(pane.style.top).toBe('140px');
        fixture.destroy();
    });
});
