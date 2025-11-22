import { InjectionToken } from '@angular/core';

/**
 * Button variant types
 */
export type LibButtonVariant = 'primary' | 'secondary' | 'tertiary';

/**
 * Button appearance types (Material Design 3)
 */
export type LibButtonAppearance = '' | 'filled' | 'outlined' | 'elevated' | 'tonal';

/**
 * Accessibility validation mode
 */
export type LibA11yMode = 'strict' | 'warn' | 'off';

/**
 * Configuration interface for lib-button directives and components
 */
export interface LibButtonConfig {
    /**
     * Default button variant
     * @default 'primary'
     */
    defaultVariant?: LibButtonVariant;

    /**
     * Default button appearance
     * @default 'filled'
     */
    defaultAppearance?: LibButtonAppearance;

    /**
     * Accessibility validation mode
     * - 'strict': Errors logged to console, visual indicators shown
     * - 'warn': Warnings logged to console only
     * - 'off': No validation
     * @default 'warn'
     */
    a11yMode?: LibA11yMode;

    /**
     * Loading state defaults
     */
    loadingDefaults?: {
        /**
         * Default diameter for loading spinner
         * @default 20
         */
        diameter?: number;
        /**
         * Default loading label prefix
         * @default 'Loading'
         */
        labelPrefix?: string;
        /**
         * Stroke width for spinner
         * @default 2
         */
        strokeWidth?: number;
    };

    /**
     * Whether to enforce tooltips on icon buttons
     * @default true
     */
    enforceIconButtonTooltips?: boolean;

    /**
     * Forbidden Material button variants (validation)
     * These variants are incompatible with libBtn directive
     * @default ['mat-raised-button', 'mat-fab', 'mat-mini-fab', 'mat-stroked-button', 'mat-flat-button']
     */
    forbiddenVariants?: string[];
}

/**
 * Default configuration values
 */
export const DEFAULT_LIB_BUTTON_CONFIG: Required<LibButtonConfig> = {
    defaultVariant: 'primary',
    defaultAppearance: 'filled',
    a11yMode: 'warn',
    loadingDefaults: {
        diameter: 20,
        labelPrefix: 'Loading',
        strokeWidth: 2,
    },
    enforceIconButtonTooltips: true,
    forbiddenVariants: [
        'mat-raised-button',
        'mat-fab',
        'mat-mini-fab',
        'mat-stroked-button',
        'mat-flat-button',
    ],
};

/**
 * Injection token for lib-button configuration
 *
 * @example
 * ```ts
 * // Provide custom config in app.config.ts
 * providers: [
 *   {
 *     provide: LIB_BUTTON_CONFIG,
 *     useValue: { defaultVariant: 'secondary' }
 *   }
 * ]
 * ```
 */
export const LIB_BUTTON_CONFIG = new InjectionToken<LibButtonConfig>(
    'LIB_BUTTON_CONFIG',
    {
        providedIn: 'root',
        factory: () => DEFAULT_LIB_BUTTON_CONFIG,
    }
);

/**
 * Helper function to provide button configuration
 *
 * @param config - Partial configuration to override defaults
 * @returns Provider for LIB_BUTTON_CONFIG
 *
 * @example
 * ```ts
 * // app.config.ts
 * export const appConfig: ApplicationConfig = {
 *   providers: [
 *     provideLibButtonConfig({
 *       defaultVariant: 'secondary',
 *       a11yMode: 'strict'
 *     })
 *   ]
 * };
 * ```
 */
export function provideLibButtonConfig(config: Partial<LibButtonConfig>) {
    return {
        provide: LIB_BUTTON_CONFIG,
        useValue: { ...DEFAULT_LIB_BUTTON_CONFIG, ...config },
    };
}
