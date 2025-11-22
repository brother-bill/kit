// lib-a11y.provider.ts
import { delay, filter, take } from 'rxjs';
import {
    LibA11yValidatorService,
    ValidationRule,
} from './lib-a11y-validator.service';
import {
    afterNextRender,
    ApplicationRef,
    inject,
    provideAppInitializer,
} from '@angular/core';
import { iconButtonRule } from './icon-button.rule';

export function provideLibA11yValidation(options?: {
    rules?: ValidationRule[];
    customRules?: ValidationRule[];
    excludeRules?: string[];
}) {
    return [
        provideAppInitializer(() => {
            const validator = inject(LibA11yValidatorService);

            // Default rules
            const defaultRules = [iconButtonRule];

            // Register rules
            const rulesToRegister = options?.rules || defaultRules;
            const filteredRules = rulesToRegister.filter(
                r => !options?.excludeRules?.includes(r.name),
            );

            validator.registerRules(filteredRules);

            // Add custom rules if provided
            if (options?.customRules) {
                validator.registerRules(options.customRules);
            }

            afterNextRender(() => {
                validator.start();
            });
        }),
    ];
}
