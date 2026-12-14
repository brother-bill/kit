// Every file re-exported here joins the chunk of any entry point whose static
// import graph reaches this barrel: esbuild assigns code to chunks per file, so
// one barrel import in an app's bootstrap graph puts every widget below in its
// initial chunk, whichever lazy route actually uses it (`sideEffects: false`
// does not help). So code in an app's bootstrap graph (app.config, the root
// component, app.routes, root-provided services and stores) imports ngx-ui by
// deep path: `@singularity/ngx-ui/<path under src/lib>`, naming a file, not a
// directory (tsconfig.base.json `paths`, package.json `exports`). tt-budget
// does; lazy routes and components keep this barrel. ngx-auth and ngx-utils
// do not import ngx-ui at all (audit LIB-14), so their barrels cannot reach it.
// tt-budget's `initial` budget (angular.json) is the tripwire: one barrel
// import in its bootstrap graph adds ~500 kB.

// ========================================
// Providers (Recommended entry point)
// ========================================
export * from './lib/providers/lib-ui.providers';
export * from './lib/providers/optional-translate';
export * from './lib/providers/lib-default-strings';

// ========================================
// Configuration
// ========================================
export * from './lib/config/lib-a11y.config';

// ========================================
// Button Feature (Directives + Config + Services)
// ========================================
export * from './lib/components/base/lib-button';
// LibIconBtnDirective and LibBtnLoadingDirective are libBtn's hostDirectives, exported
// only under ɵ names: import LibBtnDirective in your components.

// ========================================
// Interactive Element Directive
// ========================================
export * from './lib/directives/lib-interactive.directive';
export * from './lib/a11y/lib-key-activation';
export * from './lib/directives/lib-roving-toolbar.directive';
export * from './lib/directives/lib-reveal.directive';

// ========================================
// Clipboard: a copy control and a function for stores
// ========================================
export * from './lib/directives/lib-copy';

// ========================================
// Global-selector a11y directives (apply to every <a>)
// ========================================
export * from './lib/components/base/lib-external-link';

// ========================================
// Instrument kit — operator surfaces
// ========================================
export * from './lib/components/base/lib-live-dot';
export * from './lib/components/base/lib-capacity-meter';
export * from './lib/components/base/lib-sparkline';
export * from './lib/components/base/lib-log-view';
export * from './lib/components/base/lib-stat';
export * from './lib/components/base/lib-timeline';

export * from './lib/components/base/lib-a11y-global';

// ========================================
// Components - Patterns
// ========================================
export * from './lib/components/patterns/day-night-toggle/day-night-toggle.component';
export * from './lib/components/patterns/lib-confirm-dialog';
export * from './lib/components/patterns/lib-account-menu';
export * from './lib/components/patterns/finance';

// ========================================
// Components - Base
// ========================================
export * from './lib/components/base/lib-info-pill/lib-info-pill.component';
export * from './lib/components/base/lib-alert-banner';
export * from './lib/components/base/lib-inline-message';
export * from './lib/components/base/lib-skeleton';
export * from './lib/components/base/lib-empty-state';
export * from './lib/components/base/lib-menu';
export * from './lib/components/base/lib-sidenav/lib-sidenav.component';
export * from './lib/components/base/lib-sidenav-nav/lib-sidenav-nav.types';
export * from './lib/components/base/lib-sidenav-nav/lib-sidenav-nav.component';
export * from './lib/components/base/lib-toolbar/lib-toolbar.component';
export * from './lib/components/base/lib-tooltip/lib-tooltip.directive';
export * from './lib/components/base/lib-panel-stack/lib-panel-stack.component';
export * from './lib/components/base/lib-command-bar';
export * from './lib/components/base/lib-info-tip';
export * from './lib/components/base/lib-coach-mark';
export * from './lib/types/lib-pill-filter.types';
export * from './lib/components/base/lib-pill-select';
export * from './lib/components/base/lib-pill-tree';
export * from './lib/components/base/lib-date-range-select';
export * from './lib/components/base/lib-date-paginator';
export * from './lib/components/base/lib-grid-table';
export * from './lib/components/base/lib-progress-bar/lib-progress-bar.component';
export * from './lib/components/base/lib-spinner/lib-spinner.component';
export * from './lib/components/base/lib-divider/lib-divider.component';
export * from './lib/components/base/lib-checkbox/lib-checkbox.component';
export * from './lib/components/base/lib-chip/lib-chip.component';
export * from './lib/components/base/lib-slide-toggle/lib-slide-toggle.component';
export * from './lib/components/base/lib-badge/lib-badge.directive';
export * from './lib/components/base/lib-button-toggle/lib-button-toggle.component';
export * from './lib/components/base/lib-choice-card/lib-choice-card.component';
export * from './lib/components/base/lib-paginator/lib-paginator.component';
export * from './lib/components/base/lib-tabs/lib-tabs.component';
export * from './lib/components/base/lib-expansion-panel/lib-expansion-panel.component';
export * from './lib/components/base/lib-disclosure/lib-disclosure.directive';
export * from './lib/components/base/lib-calendar/lib-calendar.component';
export * from './lib/components/base/lib-datepicker';
export * from './lib/components/base/lib-form-field';
export * from './lib/components/base/lib-select';
export * from './lib/components/base/lib-icon/lib-icon.component';
export {
    LIB_ICON_NAMES,
    type LibIconName,
} from './lib/components/base/lib-icon/icon-sprite.generated';
export * from './lib/components/base/lib-card/lib-card.component';
export * from './lib/components/base/lib-editable-cell';
export * from './lib/components/base/lib-grid-calendar';
export * from './lib/components/base/lib-skip-link';
export * from './lib/components/base/lib-stacked-sections';

// ========================================
// Moved to @singularity/ngx-utils (audit LIB-14): storage, API availability,
// connection quality and health, chunk-load recovery. Deprecated re-exports
// for one release; import them from ngx-utils.
// ========================================
export * from './lib/ngx-utils-reexports';

// ========================================
// Dates
// ========================================
export * from './lib/dates/date-only';

// ========================================
// Services
// ========================================
export * from './lib/services/breakpoint/breakpoint.service';
export * from './lib/services/motion/lib-motion.service';
export * from './lib/services/motion/reduced-motion';
export * from './lib/services/ui-scale/lib-ui-scale.service';
export * from './lib/services/ui-scale/ui-scale-curve';
export * from './lib/services/responsive-dialog/responsive-dialog.service';
export * from './lib/services/responsive-dialog/lib-dialog-ref';
export * from './lib/services/responsive-dialog/lib-dialog.directives';
export {
    LibSnackbarService,
    LibSnackbarRef,
    type LibSnackbarConfig,
} from './lib/services/snackbar/lib-snackbar.service';
export * from './lib/services/bottom-sheet/lib-bottom-sheet.service';
// The banners of ngx-utils's networking services (the services moved, LIB-14)
export * from './lib/services/api-availability/api-availability-banner.component';
export * from './lib/services/chunk-load/page-load-error.component';
// Route titles (WCAG 2.4.2) and focus-on-navigate (2.4.3, 4.1.3) for SPAs
export * from './lib/services/route-a11y';
export * from './lib/services/connection-health/connection-health-banner.component';

// ========================================
// Overlay primitive (floating panels: positioning, focus trap, dismissal)
// ========================================
export * from './lib/overlay/lib-overlay-controller';
export * from './lib/overlay/lib-overlay-origin';

// ========================================
// Accessibility
// ========================================
export * from './lib/a11y/lib-a11y.provider';
export type { ValidationRule, ValidationResult } from './lib/a11y/lib-a11y-validator.service';
export * from './lib/a11y/icon-button.rule';
export * from './lib/a11y/table.rule';

// ========================================
// Game Components (style-agnostic game UI)
// ========================================
export * from './lib/components/game/lib-game-menu';
export * from './lib/components/game/lib-game-button/lib-game-button.directive';
export * from './lib/components/game/lib-game-range/lib-game-range.directive';
export * from './lib/components/game/lib-game-stepper';
export * from './lib/components/game/lib-game-search';
export * from './lib/components/game/lib-game-count';
export * from './lib/components/game/lib-game-choice/lib-game-choice.directive';
export * from './lib/components/game/lib-game-stage/lib-game-stage.directive';
export * from './lib/components/game/lib-game-scroll-strip/lib-game-scroll-strip.component';
export * from './lib/components/game/lib-game-action-bar';
export * from './lib/components/game/lib-game-popover';
export * from './lib/components/game/lib-game-notice';
export * from './lib/components/game/lib-game-glyph/lib-game-glyph.component';
export * from './lib/components/game/lib-game-glyph/lib-game-glyph.tables';
export * from './lib/components/game/lib-game-drag-handle/lib-game-drag-handle.directive';

// ========================================
// Gamepad and sound services. The rule (audit LIB-14): ngx-ui holds what
// renders or styles; ngx-utils holds everything else, browser APIs
// included, so a new non-UI service goes there. These predate the rule and
// stay until they are moved on their own ticket (the game components above
// use them).
// ========================================
export * from './lib/services/gamepad/lib-gamepad.service';
export * from './lib/services/gamepad/lib-gamepad.types';
export * from './lib/services/gamepad/lib-gamepad.config';
export * from './lib/services/gamepad/lib-gamepad-family';
export * from './lib/services/gamepad/haptics/lib-gamepad-haptics.service';
export * from './lib/services/gamepad/remap/lib-gamepad-bindings.service';
export * from './lib/services/sound-fx/lib-sound-fx.service';
