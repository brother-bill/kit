import { InjectionToken } from '@angular/core';
import { ValidationRule } from '../a11y/lib-a11y-validator.service';

/**
 * Configuration interface for accessibility validation
 */
export interface LibA11yConfig {
    /**
     * Whether to enable accessibility validation
     * @default true (in development mode only)
     */
    enabled?: boolean;

    /**
     * Custom validation rules to add
     */
    customRules?: ValidationRule[];

    /**
     * Rule names to exclude from validation
     */
    excludeRules?: string[];

    /**
     * Whether to show visual indicators for violations
     * @default true
     */
    showVisualIndicators?: boolean;

    /**
     * Debounce time for validation (ms)
     * @default 300
     */
    debounceTime?: number;

    /**
     * Whether to validate on initial render
     * @default true
     */
    validateOnInit?: boolean;

    /**
     * Initial validation delay (ms)
     * Gives time for bindings to initialize
     * @default 500
     */
    initialValidationDelay?: number;
}

/**
 * Default configuration values
 */
export const DEFAULT_LIB_A11Y_CONFIG: Required<LibA11yConfig> = {
    enabled: true,
    customRules: [],
    excludeRules: [],
    showVisualIndicators: true,
    debounceTime: 300,
    validateOnInit: true,
    initialValidationDelay: 500,
};

/**
 * Injection token for accessibility configuration
 *
 * @example
 * ```ts
 * // Provide custom config
 * providers: [
 *   {
 *     provide: LIB_A11Y_CONFIG,
 *     useValue: { enabled: false }
 *   }
 * ]
 * ```
 */
export const LIB_A11Y_CONFIG = new InjectionToken<LibA11yConfig>(
    'LIB_A11Y_CONFIG',
    {
        providedIn: 'root',
        factory: () => DEFAULT_LIB_A11Y_CONFIG,
    }
);

/**
 * Helper function to provide accessibility configuration
 *
 * @param config - Partial configuration to override defaults
 * @returns Provider for LIB_A11Y_CONFIG
 *
 * @example
 * ```ts
 * // app.config.ts
 * export const appConfig: ApplicationConfig = {
 *   providers: [
 *     provideLibA11yConfig({
 *       enabled: true,
 *       showVisualIndicators: false
 *     })
 *   ]
 * };
 * ```
 */
export function provideLibA11yConfig(config: Partial<LibA11yConfig>) {
    return {
        provide: LIB_A11Y_CONFIG,
        useValue: { ...DEFAULT_LIB_A11Y_CONFIG, ...config },
    };
}
