import type { EmbeddedViewRef } from '@angular/core';
import { Directive, TemplateRef, ViewContainerRef, effect, inject, input } from '@angular/core';
import { BreakpointService } from '../../../services/breakpoint/breakpoint.service';

/**
 * Semantic-name shortcuts the directive accepts as inputs. Maps each name to a
 * predicate evaluated against the current viewport.
 *
 * - `'phone'` → `< 600px`
 * - `'tablet'` → `[600, 960)`
 * - `'compact'` → `< 960px` (phone OR tablet)
 * - `'desktop'` → `>= 960px`
 * - `'wide'` → `>= 1280px`
 * - `'extraWide'` → `>= 1920px`
 *
 * Pass an array to combine ("render if ANY match") — e.g. `['phone', 'tablet']`
 * is semantically the same as `'compact'`. Useful when you want to opt some
 * tablet sizes into a phone layout but not all.
 */
export type LibBreakpointMatcher =
    | 'phone'
    | 'tablet'
    | 'compact'
    | 'desktop'
    | 'wide'
    | 'extraWide';

/**
 * Structural directive that renders its template only when the current viewport
 * matches the given breakpoint matcher. Pairs with `BreakpointService` and the
 * `_breakpoints.scss` mixin set so layout decisions stay coherent across the
 * three layers (TS / template / CSS).
 *
 * @example
 * ```html
 * <!-- Phone-only FAB -->
 * <button *libIfBreakpoint="'phone'">⊕</button>
 *
 * <!-- Desktop-only side panel -->
 * <aside *libIfBreakpoint="'desktop'">…</aside>
 *
 * <!-- Else branch (the standard structural directive idiom) -->
 * <div *libIfBreakpoint="'compact'; else desktopShell">mobile shell</div>
 * <ng-template #desktopShell>desktop shell</ng-template>
 *
 * <!-- Multi-match (any of) -->
 * <div *libIfBreakpoint="['phone', 'tablet']">covered by 'compact', explicit form</div>
 * ```
 *
 * Children are NOT rendered when the matcher is false — the DOM stays clean and
 * focus order isn't polluted by hidden elements. For show/hide semantics where
 * you want to keep state across breakpoints, use `[ngClass]` with bound
 * `BreakpointService` signals instead.
 */
@Directive({
    selector: '[libIfBreakpoint]',
    standalone: true,
})
export class LibIfBreakpointDirective {
    private readonly bp = inject(BreakpointService);
    private readonly tpl = inject(TemplateRef<unknown>);
    private readonly vcr = inject(ViewContainerRef);

    /**
     * Matcher expression. Accepts a single semantic name (`'phone'`, `'tablet'`,
     * `'compact'`, `'desktop'`, `'wide'`, `'extraWide'`) or an array of them
     * combined as OR. Setting via the standard structural-directive shorthand:
     * `*libIfBreakpoint="'phone'"`.
     */
    readonly libIfBreakpoint = input.required<LibBreakpointMatcher | LibBreakpointMatcher[]>();

    /** Optional `else` template — rendered when the matcher is false. */
    readonly libIfBreakpointElse = input<TemplateRef<unknown> | null>(null);

    private currentRef: EmbeddedViewRef<unknown> | null = null;
    private renderingElse = false;

    constructor() {
        effect(() => {
            const matchers = this.libIfBreakpoint();
            const elseTpl = this.libIfBreakpointElse();

            const list = Array.isArray(matchers) ? matchers : [matchers];
            const matched = list.some(name => this.evaluate(name));

            if (matched) {
                this.render(this.tpl, /* isElse */ false);
            } else if (elseTpl) {
                this.render(elseTpl, /* isElse */ true);
            } else {
                this.clear();
            }
        });
    }

    private evaluate(name: LibBreakpointMatcher): boolean {
        switch (name) {
            case 'phone':
                return this.bp.isPhone();
            case 'tablet':
                return this.bp.isTablet();
            case 'compact':
                return this.bp.isCompact();
            case 'desktop':
                return this.bp.isDesktop();
            case 'wide':
                return this.bp.isWide();
            case 'extraWide':
                return this.bp.isExtraWide();
        }
    }

    private render(tpl: TemplateRef<unknown>, isElse: boolean): void {
        // If we're already rendering the same branch, keep the existing view to
        // preserve any focus / form-state inside it. Re-create only when
        // switching branches.
        if (this.currentRef && this.renderingElse === isElse) return;
        this.clear();
        this.currentRef = this.vcr.createEmbeddedView(tpl);
        this.renderingElse = isElse;
    }

    private clear(): void {
        if (this.currentRef) {
            this.currentRef.destroy();
            this.currentRef = null;
        }
        this.vcr.clear();
    }
}
