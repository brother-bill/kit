import { NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    Directive,
    inject,
    Injector,
    input,
    output,
    signal,
    TemplateRef,
    ViewEncapsulation,
    type ElementRef,
    viewChild,
} from '@angular/core';

/**
 * Declares one step of a {@link LibPanelStackComponent}. The step name is the
 * value of the attribute: `<ng-template libPanelStep="create">…</ng-template>`.
 */
@Directive({
    selector: 'ng-template[libPanelStep]',
    standalone: true,
})
export class LibPanelStepDirective {
    readonly name = input.required<string>({ alias: 'libPanelStep' });
    readonly template = inject(TemplateRef);
}

/**
 * Multi-step panel: one visible step at a time, with push/pop navigation that
 * morphs the panel in place instead of stacking a second popup over the first
 * (refactor-2026-07 bug E — "Create new payee" opening a second overlay on
 * top of the payee menu).
 *
 * - `push(name)` shows a step and moves focus to its first tabbable element;
 *   `pop()` returns to the previous step and restores focus to the element
 *   that triggered the push.
 * - Escape pops one step (consumed) before it is allowed to reach whatever
 *   hosts the panel — so backing out of a sub-step never dismisses the whole
 *   popup/dialog.
 * - Step changes animate with a short slide/fade (direction-aware), disabled
 *   under `prefers-reduced-motion`.
 *
 * ```html
 * <lib-panel-stack #stack>
 *     <ng-template libPanelStep="root">
 *         …list… <button (click)="stack.push('create')">Create new</button>
 *     </ng-template>
 *     <ng-template libPanelStep="create">
 *         …form… <button (click)="stack.pop()">Cancel</button>
 *     </ng-template>
 * </lib-panel-stack>
 * ```
 */
@Component({
    selector: 'lib-panel-stack',
    standalone: true,
    exportAs: 'libPanelStack',
    imports: [NgTemplateOutlet],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    template: `
        <div
            #viewport
            class="lib-panel-stack__step"
            [class.lib-panel-stack__step--push]="lastMove() === 'push'"
            [class.lib-panel-stack__step--pop]="lastMove() === 'pop'"
            (keydown)="onKeydown($event)">
            @if (activeTemplate(); as tpl) {
                <ng-container *ngTemplateOutlet="tpl" />
            }
        </div>
    `,
    styles: [
        `
            /* A flex column that can SHRINK inside a height-capped host (e.g. a
               popup with max-height) — min-height: 0 is what lets the bound
               propagate down to the step so internal scroll regions activate. */
            lib-panel-stack {
                display: flex;
                flex-direction: column;
                min-height: 0;
                overflow: hidden;
            }

            .lib-panel-stack__step {
                display: flex;
                flex-direction: column;
                min-height: 0;
                /* Steps that declare no scroll region of their own scroll as a
                   whole; steps with a bounded flex body (e.g. pill-tree's
                   .tree-body) fit exactly and never trigger this. */
                overflow-y: auto;

                /* Children keep natural height so tall step content overflows
                   into the step's scroll instead of being flex-shrunk. Scroll
                   bodies opt back in with their own flex (higher specificity,
                   e.g. .lib-pill-tree-popup .tree-body { flex: 1 }). */
                > * {
                    flex-shrink: 0;
                }
            }

            .lib-panel-stack__step--push {
                animation: lib-panel-stack-in-fwd 160ms ease-out;
            }
            .lib-panel-stack__step--pop {
                animation: lib-panel-stack-in-back 160ms ease-out;
            }

            @keyframes lib-panel-stack-in-fwd {
                from {
                    opacity: 0;
                    transform: translateX(24px);
                }
                to {
                    opacity: 1;
                    transform: translateX(0);
                }
            }
            @keyframes lib-panel-stack-in-back {
                from {
                    opacity: 0;
                    transform: translateX(-24px);
                }
                to {
                    opacity: 1;
                    transform: translateX(0);
                }
            }

            @media (prefers-reduced-motion: reduce) {
                .lib-panel-stack__step--push,
                .lib-panel-stack__step--pop {
                    animation: none;
                }
            }
        `,
    ],
    host: { class: 'lib-panel-stack' },
})
export class LibPanelStackComponent {
    private readonly contentSteps = contentChildren(LibPanelStepDirective);
    private readonly viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
    private readonly injector = inject(Injector);

    /** Step shown when nothing has been pushed. Defaults to the first step. */
    readonly initialStep = input<string | null>(null);

    /**
     * Steps passed in from outside the stack's own content — needed by hosts
     * that re-project consumer-declared `libPanelStep` templates (content
     * queries can't see through an `ng-content` boundary, so a wrapping
     * component queries its own content and hands the steps down here).
     */
    readonly extraSteps = input<readonly LibPanelStepDirective[]>([]);

    private readonly steps = computed(() => [...this.contentSteps(), ...this.extraSteps()]);

    /** Emits the active step name after every push/pop. */
    readonly stepChange = output<string>();

    /** Names of steps pushed on top of the root (empty at root). */
    private readonly stack = signal<string[]>([]);
    /** Focus-restore targets recorded per push. */
    private readonly focusOrigins: (HTMLElement | null)[] = [];
    /** Direction of the last transition, drives the enter animation. */
    protected readonly lastMove = signal<'push' | 'pop' | null>(null);

    /** How many steps are pushed above the root. */
    readonly depth = computed(() => this.stack().length);

    /** The active step's name. */
    readonly activeStep = computed(() => {
        const pushed = this.stack();
        if (pushed.length > 0) return pushed[pushed.length - 1];
        const steps = this.steps();
        return this.initialStep() ?? (steps.length > 0 ? steps[0].name() : null);
    });

    protected readonly activeTemplate = computed(() => {
        const name = this.activeStep();
        return this.steps().find(step => step.name() === name)?.template ?? null;
    });

    /** Show `name`, remembering the current focus for restoration on pop(). */
    push(name: string): void {
        if (!this.steps().some(step => step.name() === name)) return;
        this.focusOrigins.push(
            document.activeElement instanceof HTMLElement ? document.activeElement : null,
        );
        this.stack.update(s => [...s, name]);
        this.lastMove.set('push');
        this.stepChange.emit(name);
        afterNextRender(() => this.focusFirstTabbable(), { injector: this.injector });
    }

    /** Return to the previous step, restoring focus to the push origin. */
    pop(): void {
        if (this.stack().length === 0) return;
        const origin = this.focusOrigins.pop() ?? null;
        this.stack.update(s => s.slice(0, -1));
        this.lastMove.set('pop');
        this.stepChange.emit(this.activeStep() ?? '');
        afterNextRender(
            () => {
                if (origin?.isConnected) {
                    origin.focus();
                } else {
                    this.focusFirstTabbable();
                }
            },
            { injector: this.injector },
        );
    }

    /** Pop everything back to the root step (no focus juggling). */
    reset(): void {
        this.focusOrigins.length = 0;
        this.stack.set([]);
        this.lastMove.set(null);
    }

    /**
     * Escape backs out one step and is consumed; only at the root does it
     * propagate to the hosting popup/dialog.
     */
    protected onKeydown(event: KeyboardEvent): void {
        if (event.key !== 'Escape' || this.stack().length === 0) return;
        event.preventDefault();
        event.stopPropagation();
        this.pop();
    }

    private focusFirstTabbable(): void {
        const tabbable = this.viewport().nativeElement.querySelector<HTMLElement>(
            '[tabindex="0"], button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
        );
        tabbable?.focus({ preventScroll: true });
    }
}
