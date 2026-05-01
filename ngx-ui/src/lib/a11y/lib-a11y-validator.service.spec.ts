import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { LibA11yValidatorService, type ValidationRule } from './lib-a11y-validator.service';

describe('LibA11yValidatorService', () => {
    let svc: LibA11yValidatorService;
    let infoSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        vi.useFakeTimers();
        TestBed.configureTestingModule({});
        svc = TestBed.inject(LibA11yValidatorService);
        infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    });

    afterEach(() => {
        svc.stop();
        // Clean up any DOM test fixtures.
        document.body.innerHTML = '';
        infoSpy.mockRestore();
        vi.useRealTimers();
    });

    function makeRule(name: string, selector: string, severity: 'error' | 'warning' = 'error') {
        const rule: ValidationRule = {
            name,
            selector,
            validate: element => ({
                severity,
                message: `Bad ${name}`,
                element,
            }),
        };
        return rule;
    }

    it('start() runs initial validation after the configured delay and applies an outline', () => {
        svc.registerRule(makeRule('test', 'button.bad'));

        const btn = document.createElement('button');
        btn.className = 'bad';
        document.body.appendChild(btn);

        svc.start();
        // Default initial delay is 500ms; advance past it.
        vi.advanceTimersByTime(600);

        expect(btn.style.outline).toBe('2px solid red');
        expect(btn.style.outlineOffset).toBe('2px');
        expect(infoSpy).toHaveBeenCalled();
    });

    it('warning severity applies an orange outline', () => {
        svc.registerRule(makeRule('warn-rule', 'div.warn', 'warning'));

        const div = document.createElement('div');
        div.className = 'warn';
        document.body.appendChild(div);

        svc.start();
        vi.advanceTimersByTime(600);

        expect(div.style.outline).toBe('2px solid orange');
    });

    it('removes the outline when the violation is resolved on a subsequent run', () => {
        svc.registerRule(makeRule('test', 'button.bad'));

        const btn = document.createElement('button');
        btn.className = 'bad';
        document.body.appendChild(btn);

        svc.start();
        vi.advanceTimersByTime(600);
        expect(btn.style.outline).toBe('2px solid red');

        // Fix the violation: remove the matching class so the rule's selector misses.
        btn.classList.remove('bad');

        // Trigger a re-validation directly (MutationObserver is mocked in test-setup).
        (svc as unknown as { validateAll(): void }).validateAll();

        expect(btn.style.outline).toBe('');
        // Also asserts a "fixed" log was emitted.
        const fixedCall = infoSpy.mock.calls.find((args: unknown[]) =>
            String(args[0]).includes('A11y FIXED'),
        );
        expect(fixedCall).toBeTruthy();
    });

    it('stop() clears outlines from violating elements', () => {
        svc.registerRule(makeRule('test', 'button.bad'));

        const btn = document.createElement('button');
        btn.className = 'bad';
        document.body.appendChild(btn);

        svc.start();
        vi.advanceTimersByTime(600);
        expect(btn.style.outline).toBe('2px solid red');

        svc.stop();
        expect(btn.style.outline).toBe('');
    });

    it('registerRules() registers multiple rules in one call', () => {
        const rules = [makeRule('r1', 'button.bad-a'), makeRule('r2', 'button.bad-b')];
        svc.registerRules(rules);

        const a = document.createElement('button');
        a.className = 'bad-a';
        const b = document.createElement('button');
        b.className = 'bad-b';
        document.body.appendChild(a);
        document.body.appendChild(b);

        svc.start();
        vi.advanceTimersByTime(600);

        expect(a.style.outline).toBe('2px solid red');
        expect(b.style.outline).toBe('2px solid red');
    });
});
