import type { EnvironmentProviders, Provider } from '@angular/core';
import { importProvidersFrom } from '@angular/core';
import type { LibButtonConfig } from '../components/base/lib-button/lib-button.config';
import { provideLibButtonConfig } from '../components/base/lib-button/lib-button.config';
import type { LibA11yConfig } from '../config/lib-a11y.config';
import { provideLibA11yConfig } from '../config/lib-a11y.config';
import { provideLibA11yValidation } from '../a11y/lib-a11y.provider';
import { MAT_BUTTON_CONFIG } from '@angular/material/button';
import {
    MAT_PROGRESS_SPINNER_DEFAULT_OPTIONS,
    MatProgressSpinnerModule,
} from '@angular/material/progress-spinner';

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

    /**
     * Whether to apply Material Design overrides
     * @default true
     */
    applyMaterialOverrides?: boolean;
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
    const providers: (Provider | EnvironmentProviders)[] = [];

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

    // Material Design overrides
    const applyMaterialOverrides = config?.applyMaterialOverrides !== false;
    if (applyMaterialOverrides) {
        providers.push(
            {
                provide: MAT_BUTTON_CONFIG,
                useValue: {
                    disabledInteractive: true,
                },
            },
            {
                provide: MAT_PROGRESS_SPINNER_DEFAULT_OPTIONS,
                useValue: {
                    diameter: config?.button?.loadingDefaults?.diameter ?? 20,
                    strokeWidth: config?.button?.loadingDefaults?.strokeWidth ?? 2,
                },
            },
            // Import MatProgressSpinnerModule so it's available for dynamic component creation
            importProvidersFrom(MatProgressSpinnerModule),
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
