import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { LibCurrencyCellComponent } from './base/lib-editable-cell/lib-currency-cell.component';
import { LibDateCellComponent } from './base/lib-editable-cell/lib-date-cell.component';
import { LibObjectCellComponent } from './base/lib-editable-cell/lib-object-cell.component';
import { LibSidenavComponent } from './base/lib-sidenav/lib-sidenav.component';
import { LibCategoryChipComponent } from './patterns/finance/lib-category-chip.component';
import { LibAccountMenuComponent } from './patterns/lib-account-menu/lib-account-menu.component';

/**
 * Audit LIB-28: these components are ViewEncapsulation.None, where Angular
 * emits `:host` unrewritten and it matches nothing, so each one's host
 * display used to be the browser default whatever its stylesheet said. They
 * now match the element; this pins that the rule reaches the host.
 * `scripts/lint-dead-host.mjs` keeps `:host` from coming back.
 *
 * Rendered from a template, not as TestBed's root: TestBed mounts a root
 * component on a `<div>`, which an element selector does not match.
 */
@Component({
    imports: [
        LibCurrencyCellComponent,
        LibDateCellComponent,
        LibObjectCellComponent,
        LibCategoryChipComponent,
        LibSidenavComponent,
        LibAccountMenuComponent,
    ],
    template: `
        <lib-currency-cell [value]="12.5" [readonly]="true" />
        <lib-date-cell value="2026-11-11" [readonly]="true" />
        <lib-object-cell label="Payee" displayText="Coffee" [readonly]="true" />
        <lib-category-chip category="FOOD_AND_DRINK_COFFEE" />
        <lib-sidenav />
        <lib-account-menu name="Ada Lovelace" email="ada@example.com" />
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
})
class HostComponent {}

describe('host display under ViewEncapsulation.None (LIB-28)', () => {
    let fixture: ComponentFixture<HostComponent>;

    beforeEach(() => {
        fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
    });

    const style = (selector: string) => {
        const host = (fixture.nativeElement as HTMLElement).querySelector(selector);
        if (!host) throw new Error(`${selector} did not render`);
        return getComputedStyle(host);
    };

    it('the editable cells are display: contents, so their button is the td box', () => {
        expect(style('lib-currency-cell').display).toBe('contents');
        expect(style('lib-date-cell').display).toBe('contents');
        expect(style('lib-object-cell').display).toBe('contents');
    });

    it('the category chip host is inline-flex and may shrink, so its label truncates', () => {
        expect(style('lib-category-chip').display).toBe('inline-flex');
        expect(parseFloat(style('lib-category-chip').minWidth)).toBe(0); // jsdom prints '0'
    });

    it('the sidenav host is a block', () => {
        // An unstyled custom element computes to inline (what it was).
        expect(style('lib-sidenav').display).toBe('block');
    });

    it('the account menu host is inline-flex and may shrink, so a long name truncates', () => {
        expect(style('lib-account-menu').display).toBe('inline-flex');
        expect(parseFloat(style('lib-account-menu').minWidth)).toBe(0);
    });
});
