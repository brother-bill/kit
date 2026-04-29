// lib-a11y-validator.service.ts
import { Injectable, inject } from '@angular/core';
import { debounceTime, Subject } from 'rxjs';
import { LIB_A11Y_CONFIG } from '../config/lib-a11y.config';

export interface ValidationRule {
    name: string;
    selector: string;
    validate: (element: Element) => ValidationResult | null;
}

export interface ValidationResult {
    severity: 'error' | 'warning' | 'info';
    message: string;
    element: Element;
    fix?: () => void;
}

@Injectable({ providedIn: 'root' })
export class LibA11yValidatorService {
    private readonly config = inject(LIB_A11Y_CONFIG, { optional: true });
    private rules = new Map<string, ValidationRule>();
    private observer?: MutationObserver;
    private violations = new Map<Element, ValidationResult[]>();

    // Track elements with visual indicators
    private elementsWithOutline = new WeakSet<Element>();
    private outlineCleanupMap = new WeakMap<Element, () => void>();

    // Debounce validation
    private validationSubject = new Subject<void>();

    constructor() {
        const debounceTimeDefault = this.config?.debounceTime ?? 300;
        // Set up debounced validation
        this.validationSubject
            .pipe(debounceTime(debounceTimeDefault))
            .subscribe(() => this.validateAll());
    }

    registerRule(rule: ValidationRule) {
        this.rules.set(rule.name, rule);
    }

    registerRules(rules: ValidationRule[]) {
        rules.forEach(rule => this.registerRule(rule));
    }

    start() {
        const enabled = this.config?.enabled ?? true;
        if (!ngDevMode || typeof document === 'undefined' || !enabled) return;

        const validateOnInit = this.config?.validateOnInit ?? true;
        const initialDelay = this.config?.initialValidationDelay ?? 500;

        // Initial validation (with delay for bindings)
        if (validateOnInit) {
            setTimeout(() => this.validateAll(), initialDelay);
        }

        // Watch for changes
        this.observer = new MutationObserver(() => {
            this.validationSubject.next();
        });

        this.observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['aria-label', 'aria-labelledby', 'title', 'role'],
        });
    }

    stop() {
        this.observer?.disconnect();
        this.clearAllOutlines();
    }

    private validateAll() {
        // Track previously violated elements
        const previousViolations = new Set(this.violations.keys());

        // Clear violations map (but NOT visual indicators yet)
        this.violations.clear();

        // Run each rule
        this.rules.forEach(rule => {
            const elements = document.querySelectorAll(rule.selector);
            elements.forEach(element => {
                // Skip if element is being removed from DOM
                if (!document.body.contains(element)) {
                    return;
                }

                const result = rule.validate(element);
                if (result) {
                    if (!this.violations.has(element)) {
                        this.violations.set(element, []);
                    }
                    this.violations.get(element)!.push(result);
                }
            });
        });

        // Remove outlines from fixed elements
        previousViolations.forEach(element => {
            if (!this.violations.has(element)) {
                // Element is now valid - remove outline
                this.removeOutline(element);
            }
        });

        // Apply outlines to new violations
        this.reportViolations();
    }

    private reportViolations() {
        this.violations.forEach((results, element) => {
            results.forEach(result => {
                // Only log if this is a new violation
                if (!this.elementsWithOutline.has(element)) {
                    const style =
                        result.severity === 'error'
                            ? 'color: red; font-weight: bold'
                            : result.severity === 'warning'
                            ? 'color: orange; font-weight: bold'
                            : 'color: blue';

                    console.info(
                        `%c[A11y ${result.severity.toUpperCase()}]%c ${result.message}`,
                        style,
                        'color: inherit',
                        element,
                    );
                }

                // Apply visual indicator if enabled
                const showVisualIndicators = this.config?.showVisualIndicators ?? true;
                if (showVisualIndicators) {
                    if (result.severity === 'error' && !this.elementsWithOutline.has(element)) {
                        this.applyOutline(element as HTMLElement, 'red');
                    } else if (
                        result.severity === 'warning' &&
                        !this.elementsWithOutline.has(element)
                    ) {
                        this.applyOutline(element as HTMLElement, 'orange');
                    }
                }
            });
        });
    }

    private applyOutline(element: HTMLElement, color: string) {
        // Store original outline styles
        const originalOutline = element.style.outline;
        const originalOutlineOffset = element.style.outlineOffset;

        // Apply violation outline
        element.style.outline = `2px solid ${color}`;
        element.style.outlineOffset = '2px';

        // Track this element
        this.elementsWithOutline.add(element);

        // Store cleanup function
        this.outlineCleanupMap.set(element, () => {
            element.style.outline = originalOutline;
            element.style.outlineOffset = originalOutlineOffset;
            this.elementsWithOutline.delete(element);
        });
    }

    private removeOutline(element: Element) {
        // Capture whether this element actually had an outline before cleanup —
        // the cleanup callback deletes the element from `elementsWithOutline`,
        // so checking after-the-fact is always false (was a latent log bug).
        const hadOutline = this.elementsWithOutline.has(element);

        const cleanup = this.outlineCleanupMap.get(element);
        if (cleanup) {
            cleanup();
            this.outlineCleanupMap.delete(element);
        }

        // Log that violation was fixed
        if (hadOutline) {
            console.info(
                '%c[A11y FIXED]%c Violation resolved',
                'color: green; font-weight: bold',
                'color: inherit',
                element,
            );
        }
    }

    private clearAllOutlines() {
        // Clean up all outlines when service stops
        this.violations.forEach((_, element) => {
            this.removeOutline(element);
        });
    }
}
