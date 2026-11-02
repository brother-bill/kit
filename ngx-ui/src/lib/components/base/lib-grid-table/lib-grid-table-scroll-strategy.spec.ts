import { CdkVirtualForOf, CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import type { CdkVirtualScrollViewport as Viewport } from '@angular/cdk/scrolling';
import { ChangeDetectionStrategy, Component, signal, viewChild } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LibUiScaleService } from '../../../services/ui-scale/lib-ui-scale.service';
import {
    GRID_TABLE_DESIGN_ROOT_FONT_PX,
    GridTableVirtualScrollStrategy,
    LibGridTableVirtualScrollDirective,
    measureRootFontPx,
    scaleDesignPx,
} from './lib-grid-table-scroll-strategy';

/**
 * The row heights the strategy is configured with are design px at a 16px
 * root, and the stylesheet draws rows as `max(<px>, <px/16 rem>)`. These
 * specs hold the one contract that keeps the scroll arithmetic and the DOM
 * agreeing: the strategy lays rows out through the same formula, at the root
 * font size the directive reads from the document, or from
 * `LibUiScaleService.rootFontPx` when there is nothing to measure.
 */

interface Row {
    id: number;
}

const rows = (count: number): Row[] => Array.from({ length: count }, (_, id) => ({ id }));

/**
 * The slice of `CdkVirtualScrollViewport` the strategy calls. It records the
 * total content size, which is where the per-row estimate shows up (rows ×
 * height), so the spec reads the effective row height off it.
 */
function fakeViewport(dataLength: number, viewportSize = 200): {
    viewport: Viewport;
    totalContentSize: () => number;
} {
    let total = 0;
    const element = document.createElement('div');
    const viewport = {
        getElementRef: () => ({ nativeElement: element }),
        getViewportSize: () => viewportSize,
        getDataLength: () => dataLength,
        getRenderedRange: () => ({ start: 0, end: 0 }),
        setRenderedRange: () => undefined,
        setRenderedContentOffset: () => undefined,
        setTotalContentSize: (size: number) => {
            total = size;
        },
        measureScrollOffset: () => 0,
        scrollToOffset: () => undefined,
    } as unknown as Viewport;
    return { viewport, totalContentSize: () => total };
}

describe('scaleDesignPx', () => {
    it('is the design figure at the 16px design root', () => {
        expect(GRID_TABLE_DESIGN_ROOT_FONT_PX).toBe(16);
        expect(scaleDesignPx(52, 16)).toBe(52);
    });

    it('grows with the root above 16px: 52 at a 20px root is 52 × 1.25', () => {
        expect(scaleDesignPx(52, 20)).toBe(65);
        expect(scaleDesignPx(72, 20)).toBe(90);
        expect(scaleDesignPx(52, 24)).toBe(78);
    });

    it('holds the px floor below 16px, like the stylesheet max(px, rem)', () => {
        // Material rebases <html> on body-medium: 14px at scale 1.
        expect(scaleDesignPx(52, 14)).toBe(52);
        // Retro's pixel font base.
        expect(scaleDesignPx(52, 9.6)).toBe(52);
    });

    it('ignores a root it cannot use', () => {
        expect(scaleDesignPx(52, 0)).toBe(52);
        expect(scaleDesignPx(52, Number.NaN)).toBe(52);
    });
});

describe('measureRootFontPx', () => {
    afterEach(() => {
        document.documentElement.style.fontSize = '';
    });

    it('reads the root font size the document computes', () => {
        document.documentElement.style.fontSize = '20px';
        expect(measureRootFontPx(document)).toBe(20);
    });

    it('is null where the environment does not resolve it (jsdom default)', () => {
        expect(measureRootFontPx(document)).toBeNull();
    });
});

describe('GridTableVirtualScrollStrategy row heights', () => {
    it('lays rows out at the design height at a 16px root', () => {
        const strategy = new GridTableVirtualScrollStrategy<Row>();
        const { viewport, totalContentSize } = fakeViewport(10);
        strategy.updateRows(rows(10));
        strategy.attach(viewport);

        expect(strategy.getDefaultRowHeight()).toBe(52);
        expect(totalContentSize()).toBe(520);
    });

    it('scales the default row height with the root font: 52 at rootFontPx 20 is 52 × 1.25', () => {
        const strategy = new GridTableVirtualScrollStrategy<Row>();
        const { viewport, totalContentSize } = fakeViewport(10);
        strategy.updateRows(rows(10));
        strategy.attach(viewport);

        strategy.updateConfig({ rootFontPx: 20 });

        expect(strategy.getDefaultRowHeight()).toBe(65);
        expect(strategy.getTwoLineRowHeight()).toBe(90);
        expect(totalContentSize()).toBe(650);
    });

    it('scales a consumer rowHeight the same way', () => {
        const strategy = new GridTableVirtualScrollStrategy<Row>();
        const { viewport, totalContentSize } = fakeViewport(4);
        strategy.updateRows(rows(4));
        strategy.attach(viewport);

        strategy.updateConfig({ defaultRowHeight: 96, rootFontPx: 20 });

        expect(strategy.getDefaultRowHeight()).toBe(120);
        expect(totalContentSize()).toBe(480);
    });

    it('keeps the px floor at a root below 16px', () => {
        const strategy = new GridTableVirtualScrollStrategy<Row>();
        const { viewport, totalContentSize } = fakeViewport(10);
        strategy.updateRows(rows(10));
        strategy.attach(viewport);

        strategy.updateConfig({ rootFontPx: 14 });

        expect(strategy.getDefaultRowHeight()).toBe(52);
        expect(totalContentSize()).toBe(520);
    });

    it('leaves an estimator figure alone and scales only the default it falls back to', () => {
        const strategy = new GridTableVirtualScrollStrategy<Row>();
        const { viewport, totalContentSize } = fakeViewport(3);
        strategy.updateRows(rows(3));
        strategy.attach(viewport);
        strategy.updateConfig({ rootFontPx: 20 });

        // Row 0 is a tall row the estimator sizes itself; the others fall
        // back to the (scaled) default.
        strategy.setRowHeightEstimator((row: Row) => (row.id === 0 ? 120 : null));

        expect(totalContentSize()).toBe(120 + 65 + 65);
    });

    it('re-lays rows out when the root font changes', () => {
        const strategy = new GridTableVirtualScrollStrategy<Row>();
        const { viewport, totalContentSize } = fakeViewport(10);
        strategy.updateRows(rows(10));
        strategy.attach(viewport);
        strategy.updateConfig({ rootFontPx: 20 });
        expect(totalContentSize()).toBe(650);

        strategy.updateConfig({ rootFontPx: 16 });
        expect(totalContentSize()).toBe(520);
    });
});

@Component({
    standalone: true,
    imports: [CdkVirtualScrollViewport, CdkVirtualForOf, LibGridTableVirtualScrollDirective],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <cdk-virtual-scroll-viewport
            #scroll="libGridTableVirtualScroll"
            libGridTableVirtualScroll
            [rows]="rows"
            [defaultRowHeight]="rowHeight()"
            style="height: 200px; display: block">
            <div *cdkVirtualFor="let row of rows">{{ row.id }}</div>
        </cdk-virtual-scroll-viewport>
    `,
})
class HostComponent {
    readonly rows = rows(20);
    readonly rowHeight = signal(52);
    readonly scroll = viewChild.required<LibGridTableVirtualScrollDirective<Row>>('scroll');
}

describe('LibGridTableVirtualScrollDirective root font', () => {
    let fixture: ComponentFixture<HostComponent>;
    /** Stands in for `LibUiScaleService`: the directive reads only `rootFontPx`. */
    const rootFontPx = signal(16);

    const settle = async () => {
        for (let i = 0; i < 2; i++) {
            fixture.detectChanges();
            await fixture.whenStable();
        }
    };

    const directive = (): LibGridTableVirtualScrollDirective<Row> =>
        fixture.componentInstance.scroll();

    beforeEach(async () => {
        rootFontPx.set(16);
        document.documentElement.style.fontSize = '';
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [{ provide: LibUiScaleService, useValue: { rootFontPx } }],
        });
        fixture = TestBed.createComponent(HostComponent);
        await settle();
    });

    afterEach(() => {
        document.documentElement.style.fontSize = '';
    });

    it('lays rows out at the design height at the default root', () => {
        expect(directive().getDefaultRowHeight()).toBe(52);
    });

    it('follows LibUiScaleService.rootFontPx when the document gives nothing to measure', async () => {
        // A preference change fires no resize; the signal is the only cue.
        rootFontPx.set(20);
        await settle();

        expect(directive().getDefaultRowHeight()).toBe(65);
        expect(directive()._scrollStrategy.getConfig().rootFontPx).toBe(20);
    });

    it('prefers what the document actually resolves 1rem to', async () => {
        // The measured root includes a look's rebasing of <html>, which the
        // service's figure leaves out: with the document at 20px the row is
        // 65 whatever the service says.
        document.documentElement.style.fontSize = '20px';
        rootFontPx.set(18);
        await settle();

        expect(directive().getDefaultRowHeight()).toBe(65);
    });

    it('scales a changed defaultRowHeight input through the same root', async () => {
        rootFontPx.set(20);
        fixture.componentInstance.rowHeight.set(96);
        await settle();

        expect(directive().getDefaultRowHeight()).toBe(120);
    });
});
