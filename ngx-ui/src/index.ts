// ========================================
// Providers (Recommended entry point)
// ========================================
export * from './lib/providers/lib-ui.providers';

// ========================================
// Configuration
// ========================================
export * from './lib/config/lib-a11y.config';

// ========================================
// Button Feature (Directives + Config + Services)
// ========================================
export * from './lib/components/base/lib-button/lib-btn.directive';
export * from './lib/components/base/lib-button/lib-icon-btn.directive';
export * from './lib/components/base/lib-button/lib-btn-loading.directive';
export * from './lib/components/base/lib-button/lib-button.config';
// Note: LibIconBtnDirective and LibBtnLoadingDirective are automatically applied via hostDirectives
// You only need to import LibBtnDirective in your components!

// ========================================
// Interactive Element Directive
// ========================================
export * from './lib/directives/lib-interactive.directive';

// ========================================
// Global-selector a11y directives (apply to every <a>)
// ========================================
export * from './lib/components/base/lib-external-link';
export * from './lib/components/base/lib-a11y-global';

// ========================================
// Components - Patterns
// ========================================
export * from './lib/components/patterns/day-night-toggle/day-night-toggle.component';
export * from './lib/components/patterns/lib-confirm-dialog';

// ========================================
// Components - Base
// ========================================
export * from './lib/components/base/lib-info-pill/lib-info-pill.component';
export * from './lib/components/base/lib-alert-banner';
export * from './lib/components/base/lib-menu/lib-menu.component';
export * from './lib/components/base/lib-menu/lib-menu.types';
export * from './lib/components/base/lib-sidenav/lib-sidenav.component';
export * from './lib/components/base/lib-sidenav-nav/lib-sidenav-nav.types';
export * from './lib/components/base/lib-toolbar/lib-toolbar.component';
export * from './lib/components/base/lib-tooltip/lib-tooltip.directive';
export * from './lib/components/base/lib-panel-stack/lib-panel-stack.component';
export * from './lib/components/base/lib-pill-filter/lib-pill-filter.types';
export * from './lib/components/base/lib-pill-select/lib-pill-select.types';
export * from './lib/components/base/lib-pill-select/lib-pill-select-panel.component';
export * from './lib/components/base/lib-pill-select/lib-pill-select-trigger.directive';
export * from './lib/components/base/lib-pill-tree/lib-pill-tree.types';
export * from './lib/components/base/lib-pill-tree/lib-pill-tree-panel.component';
export * from './lib/components/base/lib-pill-tree/lib-pill-tree-trigger.directive';
export * from './lib/components/base/lib-date-range-select/lib-date-range-select-panel.component';
export * from './lib/components/base/lib-date-range-select/lib-date-range-select-trigger.directive';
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
export * from './lib/components/base/lib-paginator/lib-paginator.component';
export * from './lib/components/base/lib-tabs/lib-tabs.component';
export * from './lib/components/base/lib-expansion-panel/lib-expansion-panel.component';
export * from './lib/components/base/lib-list/lib-list.component';
export * from './lib/components/base/lib-autocomplete/lib-autocomplete.component';
export * from './lib/components/base/lib-calendar/lib-calendar.component';
export * from './lib/components/base/lib-datepicker';
export * from './lib/components/base/lib-form-field';
export * from './lib/components/base/lib-select';
export * from './lib/components/base/lib-icon/lib-icon.component';
export { LIB_ICON_NAMES, type LibIconName } from './lib/components/base/lib-icon/icon-sprite.generated';
export * from './lib/components/base/lib-card/lib-card.component';
export * from './lib/components/base/lib-editable-cell';
export * from './lib/components/base/lib-grid-calendar';
export * from './lib/components/base/lib-skip-link';
export * from './lib/components/base/lib-resizable';
export * from './lib/components/base/lib-if-breakpoint';

// ========================================
// Services
// ========================================
export * from './lib/services/breakpoint/breakpoint.service';
export * from './lib/services/date/date.service';
export * from './lib/services/responsive-dialog/responsive-dialog.service';
export * from './lib/services/responsive-dialog/lib-dialog-ref';
export * from './lib/services/responsive-dialog/lib-dialog.directives';
export * from './lib/services/snackbar/lib-snackbar.service';
export * from './lib/services/bottom-sheet/lib-bottom-sheet.service';
export * from './lib/services/virtual-scroll';

// ========================================
// Form Components and Directives
// ========================================
export * from './lib/components/base/lib-form';

// ========================================
// Overlay primitive (floating panels: positioning, focus trap, dismissal)
// ========================================
export * from './lib/overlay/lib-overlay-controller';

// ========================================
// Accessibility
// ========================================
export * from './lib/a11y/lib-a11y.provider';
export * from './lib/a11y/lib-a11y-validator.service';
export * from './lib/a11y/icon-button.rule';
export * from './lib/a11y/table.rule';

// ========================================
// Game Components (style-agnostic game UI)
// ========================================
export * from './lib/components/game/lib-game-menu/lib-game-menu.component';
export * from './lib/components/game/lib-game-menu/lib-game-menu-item.directive';
export * from './lib/components/game/lib-game-menu/lib-game-menu.types';
export * from './lib/components/game/lib-game-typed-text/lib-game-typed-text.component';
export * from './lib/components/game/lib-game-button/lib-game-button.directive';

// ========================================
// Browser-API Services (require window/navigator)
// ========================================
export * from './lib/services/gamepad/lib-gamepad.service';
export * from './lib/services/gamepad/lib-gamepad.types';
export * from './lib/services/sound-fx/lib-sound-fx.service';
