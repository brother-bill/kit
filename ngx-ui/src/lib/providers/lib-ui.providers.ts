import type { EnvironmentProviders, Provider } from '@angular/core';
import { OVERLAY_DEFAULT_CONFIG } from '@angular/cdk/overlay';
import type { LibButtonConfig } from '../components/base/lib-button/lib-button.config';
import { provideLibButtonConfig } from '../components/base/lib-button/lib-button.config';
import type { LibA11yConfig } from '../config/lib-a11y.config';
import { provideLibA11yConfig } from '../config/lib-a11y.config';
import { provideLibA11yValidation } from '../a11y/lib-a11y.provider';

/**
 * Configuration interface for the entire ngx-ui library
 */
export interface LibUiConfig {
    /**
     * Button configuration
     */
    button?: Partial<LibButtonConfig>;

    /**
     * Accessibility configuration
     */
    a11y?: Partial<LibA11yConfig>;
}

/**
 * Provides complete configuration for ngx-ui library.
 * This is the recommended way to configure the library globally.
 *
 * @param config - Configuration object for ngx-ui
 * @returns Array of providers for Angular's dependency injection
 *
 * @example
 * ```ts
 * // app.config.ts
 * import { ApplicationConfig } from '@angular/core';
 * import { provideLibUi } from '@your-org/ngx-ui';
 *
 * export const appConfig: ApplicationConfig = {
 *   providers: [
 *     provideLibUi({
 *       button: {
 *         defaultVariant: 'secondary',
 *         a11yMode: 'strict',
 *         enforceIconButtonTooltips: true
 *       },
 *       a11y: {
 *         enabled: true,
 *         showVisualIndicators: true
 *       }
 *     })
 *   ]
 * };
 * ```
 *
 * @example
 * ```ts
 * // Minimal configuration (uses defaults)
 * export const appConfig: ApplicationConfig = {
 *   providers: [
 *     provideLibUi()
 *   ]
 * };
 * ```
 *
 * @example
 * ```ts
 * // Disable accessibility validation in production
 * export const appConfig: ApplicationConfig = {
 *   providers: [
 *     provideLibUi({
 *       a11y: {
 *         enabled: false
 *       }
 *     })
 *   ]
 * };
 * ```
 */
export function provideLibUi(config?: LibUiConfig): (Provider | EnvironmentProviders)[] {
    const providers: (Provider | EnvironmentProviders)[] = [
        // Render CDK overlays (dialogs, connected dropdowns) with normal z-index
        // stacking instead of the browser top layer (CDK's default since v20).
        // Top-layer overlays paint above ALL z-indexed content, including
        // third-party modals like Plaid/Stripe (which use very high z-indexes we
        // can't control) — that left those modals hidden *behind* our dialogs.
        // With z-index stacking they layer correctly. ngx-ui floating UI that
        // must sit above dialogs (lib-menu, lib-select) uses the top layer
        // itself, so it still wins.
        { provide: OVERLAY_DEFAULT_CONFIG, useValue: { usePopover: false } },
    ];

    // Button configuration
    if (config?.button) {
        providers.push(provideLibButtonConfig(config.button));
    }

    // A11y configuration
    if (config?.a11y) {
        providers.push(provideLibA11yConfig(config.a11y));
    }

    // A11y validation (enabled by default if config.a11y.enabled !== false)
    const a11yEnabled = config?.a11y?.enabled !== false;
    if (a11yEnabled) {
        providers.push(
            ...provideLibA11yValidation({
                customRules: config?.a11y?.customRules,
                excludeRules: config?.a11y?.excludeRules,
            }),
        );
    }

    return providers;
}

/**
 * Provides only button-related configuration.
 * Use this for granular control when you don't need the full library config.
 *
 * @param config - Button configuration
 * @returns Provider for button configuration
 *
 * @example
 * ```ts
 * // app.config.ts
 * export const appConfig: ApplicationConfig = {
 *   providers: [
 *     provideLibButton({
 *       defaultVariant: 'tertiary',
 *       a11yMode: 'strict'
 *     })
 *   ]
 * };
 * ```
 */
export function provideLibButton(config: Partial<LibButtonConfig>): Provider {
    return provideLibButtonConfig(config);
}

/**
 * Provides only accessibility-related configuration.
 * Use this for granular control when you don't need the full library config.
 *
 * @param config - Accessibility configuration
 * @returns Array of providers for accessibility
 *
 * @example
 * ```ts
 * // app.config.ts
 * export const appConfig: ApplicationConfig = {
 *   providers: [
 *     provideLibA11y({
 *       enabled: true,
 *       showVisualIndicators: false,
 *       customRules: [myCustomRule]
 *     })
 *   ]
 * };
 * ```
 */
export function provideLibA11y(
    config: Partial<LibA11yConfig>,
): (Provider | EnvironmentProviders)[] {
    return [
        provideLibA11yConfig(config),
        ...provideLibA11yValidation({
            customRules: config.customRules,
            excludeRules: config.excludeRules,
        }),
    ];
}
