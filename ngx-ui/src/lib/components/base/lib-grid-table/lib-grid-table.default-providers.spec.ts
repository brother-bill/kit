import { TestBed, type ComponentFixture } from '@angular/core/testing';
import {
    ChangeDetectionStrategy,
    Component,
    provideZonelessChangeDetection,
    type EnvironmentProviders,
    type Provider,
} from '@angular/core';
import { afterEach, describe, expect, it } from 'vitest';
import { TranslateLoader, TranslateModule, TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { provideLibUi } from '../../../providers/lib-ui.providers';
import { LibGridTableComponent } from './lib-grid-table.component';
import type { GridTableColumnDef } from './lib-grid-table.types';

/**
 * The grid table's sort and filter buttons are named by ngx-ui itself, so
 * they must be real text under the library's default providers, whatever the
 * app's i18n setup: ngx-translate with a catalogue that lacks the lib's
 * `a11y.*` keys (Storybook's, or any app but tt-budget), or no ngx-translate
 * at all. Before this, the header called `translate.instant()` directly and
 * skipped the LIB-29 English defaults, so a screen reader announced
 * "a11y.sort_by" (VRT `Base/Grid Table › SortableAndFilterable`, 2026-11-11).
 */

class EmptyCatalogueLoader implements TranslateLoader {
    getTranslation() {
        return of({});
    }
}

interface Row {
    id: number;
    name: string;
}

@Component({
    standalone: true,
    imports: [LibGridTableComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <lib-grid-table
            [dataSource]="rows"
            [columns]="columns"
            [rowKey]="rowKey"
            viewportHeight="200px"
            ariaLabel="People" />
    `,
})
class HostComponent {
    readonly rows: Row[] = [
        { id: 1, name: 'Ada' },
        { id: 2, name: 'Grace' },
    ];
    readonly rowKey = (row: Row): number => row.id;
    readonly columns: GridTableColumnDef<Row>[] = [
        { id: 'name', header: 'Name', sortable: true, filterable: true, valueAccessor: r => r.name },
    ];
}

describe('LibGridTableComponent header names under the default providers', () => {
    let fixture: ComponentFixture<HostComponent>;

    const render = async (providers: (Provider | EnvironmentProviders)[]) => {
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [provideZonelessChangeDetection(), ...provideLibUi(), ...providers],
        });
        fixture = TestBed.createComponent(HostComponent);
        document.body.appendChild(fixture.nativeElement);
        await settle();
    };

    const settle = async () => {
        for (let i = 0; i < 3; i++) {
            fixture.detectChanges();
            await fixture.whenStable();
        }
    };

    const el = () => fixture.nativeElement as HTMLElement;
    const sortButton = () => el().querySelector<HTMLButtonElement>('button.header-sort-button')!;
    const filterButton = () => el().querySelector<HTMLButtonElement>('button.header-filter-button')!;
    const nameTh = () => el().querySelector<HTMLElement>('thead th')!;

    afterEach(() => (fixture.nativeElement as HTMLElement).remove());

    it('names the sort and filter buttons in English when the catalogue lacks the keys', async () => {
        await render([
            TranslateModule.forRoot({
                loader: { provide: TranslateLoader, useClass: EmptyCatalogueLoader },
            }).providers!,
        ]);
        TestBed.inject(TranslateService).use('en');
        await settle();

        expect(sortButton().getAttribute('aria-label')).toBe('Sort by Name');
        expect(filterButton().getAttribute('aria-label')).toBe('Filter by Name');
        expect(el().innerHTML).not.toContain('a11y.');
    });

    it('names the sort button for each direction as the sort cycles', async () => {
        await render([
            TranslateModule.forRoot({
                loader: { provide: TranslateLoader, useClass: EmptyCatalogueLoader },
            }).providers!,
        ]);

        sortButton().click();
        await settle();
        expect(nameTh().getAttribute('aria-sort')).toBe('ascending');
        expect(sortButton().getAttribute('aria-label')).toBe(
            'Name, sorted ascending. Click to sort descending',
        );

        sortButton().click();
        await settle();
        expect(nameTh().getAttribute('aria-sort')).toBe('descending');
        expect(sortButton().getAttribute('aria-label')).toBe(
            'Name, sorted descending. Click to remove sort',
        );
    });

    it('names the buttons in English without ngx-translate', async () => {
        await render([{ provide: TranslateService, useValue: null }]);

        expect(sortButton().getAttribute('aria-label')).toBe('Sort by Name');
        expect(filterButton().getAttribute('aria-label')).toBe('Filter by Name');
    });

    it("takes the app's translation once its catalogue loads", async () => {
        await render([
            TranslateModule.forRoot({
                loader: { provide: TranslateLoader, useClass: EmptyCatalogueLoader },
            }).providers!,
        ]);
        const translate = TestBed.inject(TranslateService);
        translate.setTranslation('fr', {
            a11y: { sort_by: 'Trier par {{column}}', filter_by: 'Filtrer par {{column}}' },
        });
        translate.use('fr');
        await settle();

        expect(sortButton().getAttribute('aria-label')).toBe('Trier par Name');
        expect(filterButton().getAttribute('aria-label')).toBe('Filtrer par Name');
    });
});
