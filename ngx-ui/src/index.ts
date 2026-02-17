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
// Components - Patterns
// ========================================
export * from './lib/components/patterns/day-night-toggle/day-night-toggle.component';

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
export * from './lib/components/base/lib-date-range-picker/lib-date-range-picker.component';
export * from './lib/components/base/lib-bottomsheet/lib-bottomsheet.service';
export * from './lib/components/base/lib-cdk-popover/lib-cdk-popover.directive';
export * from './lib/components/base/lib-pill-filter/lib-pill-filter.types';
export * from './lib/components/base/lib-pill-select/lib-pill-select.component';
export * from './lib/components/base/lib-pill-select/lib-pill-select-panel.component';
export * from './lib/components/base/lib-pill-select/lib-pill-select-trigger.directive';
export * from './lib/components/base/lib-pill-tree/lib-pill-tree.component';
export * from './lib/components/base/lib-pill-tree/lib-pill-tree-panel.component';
export * from './lib/components/base/lib-pill-tree/lib-pill-tree-trigger.directive';
export * from './lib/components/base/lib-date-range-select/lib-date-range-select-panel.component';
export * from './lib/components/base/lib-date-range-select/lib-date-range-select-trigger.directive';
export * from './lib/components/base/lib-date-paginator';
export * from './lib/components/base/lib-table/lib-table.component';
export * from './lib/components/base/lib-table/types';
export * from './lib/components/base/lib-grid-table';
export * from './lib/components/base/lib-progress-bar/lib-progress-bar.component';
export * from './lib/components/base/lib-select/lib-select-base.component';
export * from './lib/components/base/lib-select/lib-select.component';
export * from './lib/components/base/lib-select/lib-select-panel.component';
export * from './lib/components/base/lib-select/lib-tree-select.component';
export * from './lib/components/base/lib-select/lib-tree-select-panel.component';
export * from './lib/components/base/lib-card/lib-card.component';
export * from './lib/components/base/lib-editable-cell';
export * from './lib/components/base/lib-grid-calendar';
export * from './lib/components/base/lib-week-strip';
export * from './lib/components/base/lib-day-timeline';

// ========================================
// Services
// ========================================
export * from './lib/services/dialog/dialog.service';
export * from './lib/services/breakpoint/breakpoint.service';
export * from './lib/services/date/date.service';
export * from './lib/services/virtual-scroll';

// ========================================
// Form Components and Directives
// ========================================
export * from './lib/components/base/lib-form';

// ========================================
// Accessibility
// ========================================
export * from './lib/a11y/lib-a11y.provider';
export * from './lib/a11y/lib-a11y-validator.service';
export * from './lib/a11y/icon-button.rule';
export * from './lib/a11y/table.rule';
