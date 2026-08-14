import { InjectionToken } from '@angular/core';

/**
 * Button variant types (colour intent). `warn` maps to the error role and is used
 * for destructive actions.
 */
export type LibButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'warn' | 'neutral';

/**
 * Button density. `sm` is for dense operator surfaces — toolbars, table rows,
 * card footers — where a 40px control per row is most of the row. It changes
 * height, padding and type scale only; colour and appearance are orthogonal.
 */
export type LibButtonSize = 'sm' | 'md';

/**
 * Button visual appearance. Self-sufficient ngx-ui styling via `--ui-*` tokens.
 */
export type LibButtonAppearance =
    | 'text'
    | 'filled'
    | 'outlined'
    | 'elevated'
    | 'tonal'
    | 'icon'
    | 'fab'
    | 'mini-fab';

/**
 * Accessibility validation mode
 */
export type LibA11yMode = 'strict' | 'warn' | 'off';

/**
 * Configuration interface for lib-button directives
 */
export interface LibButtonConfig {
    /**
     * Default button variant
     * @default 'primary'
     */
    defaultVariant?: LibButtonVariant;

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
}

/**
 * Default configuration values
 */
export const DEFAULT_LIB_BUTTON_CONFIG: Required<LibButtonConfig> = {
    defaultVariant: 'primary',
    a11yMode: 'warn',
    loadingDefaults: {
        diameter: 20,
        strokeWidth: 2,
    },
    enforceIconButtonTooltips: true,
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
export const LIB_BUTTON_CONFIG = new InjectionToken<LibButtonConfig>('LIB_BUTTON_CONFIG', {
    providedIn: 'root',
    factory: () => DEFAULT_LIB_BUTTON_CONFIG,
});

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
