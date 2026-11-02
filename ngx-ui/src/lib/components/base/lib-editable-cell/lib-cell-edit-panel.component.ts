import { A11yModule, CdkTrapFocus } from '@angular/cdk/a11y';
import { CdkConnectedOverlay, type CdkOverlayOrigin } from '@angular/cdk/overlay';
import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    type ElementRef,
    inject,
    input,
    output,
    viewChild,
    ViewEncapsulation,
} from '@angular/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibBtnDirective } from '../lib-button/lib-btn.directive';
import {
    type CellEditPanelHandle,
    focusIsUnclaimed,
    LibCellEditPanelRegistry,
} from './lib-cell-edit-panel-registry.service';

/**
 * Base cell edit panel component using CDK overlay.
 *
 * This component provides the overlay panel structure with footer action buttons
 * (Cancel/Undo + Save/Ok). The body content can be projected for custom editors.
 *
 * Usage:
 * ```html
 * <div cdkOverlayOrigin #trigger="cdkOverlayOrigin">
 *   <!-- Your cell display content -->
 * </div>
 *
 * <lib-cell-edit-panel
 *   [origin]="trigger"
 *   [isOpen]="isEditing()"
 *   [hasOverride]="hasOverride"
 *   [isSaving]="isSaving()"
 *   (save)="onSave()"
 *   (cancel)="onCancel()"
 *   (undo)="onUndo()">
 *   <!-- Your custom editor content goes here -->
 *   <ng-content></ng-content>
 * </lib-cell-edit-panel>
 * ```
 */
@Component({
    selector: 'lib-cell-edit-panel',
    imports: [
        A11yModule,
        CdkConnectedOverlay,
        LibBtnDirective,
        LibIconComponent,
        LibBtnDirective,
    ],
    template: `
        <ng-template
            cdkConnectedOverlay
            [cdkConnectedOverlayOrigin]="origin()"
            [cdkConnectedOverlayOpen]="isOpen()"
            [cdkConnectedOverlayHasBackdrop]="useBackdrop()"
            [cdkConnectedOverlayBackdropClass]="'cdk-overlay-transparent-backdrop'"
            [cdkConnectedOverlayPositions]="overlayPositions"
            [cdkConnectedOverlayPush]="true"
            [cdkConnectedOverlayFlexibleDimensions]="true"
            [cdkConnectedOverlayViewportMargin]="8"
            (backdropClick)="onBackdropClick()"
            (detach)="onOverlayDetach()">
            <div
                #panelElement
                class="lib-cell-edit-panel"
                role="dialog"
                cdkTrapFocus
                [attr.aria-label]="ariaLabel()"
                (keydown)="onPanelKeydown($event)">
                <!-- Body content (projected) -->
                <div class="panel-body" [class.no-padding]="noPadding()">
                    <ng-content></ng-content>
                </div>

                <!-- Footer with action buttons: Undo | Cancel | Save -->
                <div class="panel-footer">
                    <button appearance="text"
                       
                        libBtn="tertiary"
                        type="button"
                        class="undo-btn"
                        [disabled]="isSaving() || !hasOverride()"
                        (click)="onUndoClick()">
                        <lib-icon name="undo" />
                        Undo
                    </button>
                    <button appearance="text"
                       
                        libBtn="tertiary"
                        type="button"
                        class="cancel-btn"
                        [disabled]="isSaving()"
                        (click)="onCancelClick()">
                        Cancel
                    </button>
                    <button appearance="text"
                       
                        libBtn="primary"
                        type="button"
                        class="save-btn"
                        [loading]="isSaving()"
                        [disabled]="!canSave()"
                        (click)="onSaveClick()">
                        Save
                    </button>
                </div>
            </div>
        </ng-template>
    `,
    styles: [
        `
            .lib-cell-edit-panel {
                display: flex;
                flex-direction: column;
                /* max(<px>, <px/16 rem>) (styles/_tokens.scss): the panel and
                   its body floor grow with --lib-ui-scale and never fall below
                   today's size in material's 87.5% root. */
                min-width: max(200px, 12.5rem);
                max-width: max(320px, 20rem);
                /*
                 * 100% keeps the panel inside the height CDK gives the pane
                 * when space is tight (flexible dimensions); 25rem is the cap
                 * when there is room to spare. Without the 100% the panel kept
                 * its full height, overflowed the pane and had its footer and
                 * lower options clipped away with no way to scroll to them.
                 */
                max-height: min(25rem, 100%);
                background-color: var(--ui-surface-container, #f3eff4);
                border: 1px solid
                    color-mix(in srgb, var(--ui-on-surface, #1d1b20) 12%, transparent);
                border-radius: 0.5rem;
                box-shadow: 0px 5px 15px rgba(0, 0, 0, 0.2);
                overflow: hidden;

                .panel-body {
                    padding: 0.75rem;
                    min-height: max(40px, 2.5rem);
                    flex: 1 1 auto;
                    overflow-y: auto;

                    &:empty {
                        display: none;
                    }

                    &.no-padding {
                        padding: 0;
                        /* Use flexbox so child can fill available space */
                        display: flex;
                        flex-direction: column;
                        /* Fill remaining panel space, allow shrinking */
                        flex: 1;
                        min-height: 0;
                        /* Clip at this level - child tree-body will handle scrolling */
                        overflow: hidden;
                    }
                }

                .panel-footer {
                    display: flex;
                    justify-content: flex-end;
                    gap: 0.5rem;
                    padding: 0.5rem 0.75rem;
                    border-top: 1px solid
                        color-mix(in srgb, var(--ui-on-surface, #1d1b20) 8%, transparent);
                    background-color: color-mix(
                        in srgb,
                        var(--ui-surface, #fffbfe) 50%,
                        transparent
                    );
                    flex-shrink: 0;

                    .undo-btn {
                        margin-right: auto;
                    }
                }
            }
        `,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
})
export class LibCellEditPanelComponent implements CellEditPanelHandle {
    /** The overlay origin element (cell trigger) */
    origin = input.required<CdkOverlayOrigin>();

    /** Whether the panel is open */
    isOpen = input<boolean>(false);

    /** Whether there is an existing override (shows Undo vs Cancel) */
    hasOverride = input<boolean>(false);

    /** Whether a save operation is in progress */
    isSaving = input<boolean>(false);

    /** Whether the current value is valid and can be saved */
    canSave = input<boolean>(true);

    /** ARIA label for the dialog */
    ariaLabel = input<string>('Edit cell');

    /** Whether to auto-focus the panel when opened (set to false for inline editing cells) */
    autoFocus = input<boolean>(true);

    /** Whether Tab key should close the panel (true for inline cells, false for panel-based cells) */
    closeOnTab = input<boolean>(false);

    /** Whether arrow keys should close the panel (true for inline cells, false when panel has navigable content) */
    closeOnArrowKeys = input<boolean>(false);

    /** Whether to use a backdrop (set to false for inline cells to allow clicking on the origin) */
    useBackdrop = input<boolean>(true);

    /** Whether to remove padding from panel body (useful for tree editors that handle their own padding) */
    noPadding = input<boolean>(false);

    /** Emitted when save button is clicked */
    save = output<void>();

    /** Emitted when cancel button is clicked */
    // eslint-disable-next-line @angular-eslint/no-output-native
    cancel = output<void>();

    /** Emitted when undo button is clicked (reset to original value) */
    undo = output<void>();

    /** Emitted when panel is closed (backdrop click or escape) */
    closed = output<void>();

    /** Emitted when focus should return to the origin (Shift+Tab on first element) */
    requestFocusOrigin = output<void>();

    /** Reference to the panel element */
    panelElement = viewChild<ElementRef<HTMLElement>>('panelElement');

    /** The panel's focus trap — present only while the panel is open */
    private trapFocus = viewChild(CdkTrapFocus);

    /** Where focus was when the panel opened, to hand it back on close */
    private returnFocusTo: HTMLElement | null = null;

    /** Destroy ref for cleanup */
    private destroyRef = inject(DestroyRef);

    /** Tracks the single open cell editor */
    private registry = inject(LibCellEditPanelRegistry);

    /** Overlay position configuration - positions panel directly below/above cell */
    readonly overlayPositions = [
        {
            originX: 'start' as const,
            originY: 'bottom' as const,
            overlayX: 'start' as const,
            overlayY: 'top' as const,
            offsetY: 2,
        },
        {
            originX: 'start' as const,
            originY: 'top' as const,
            overlayX: 'start' as const,
            overlayY: 'bottom' as const,
            offsetY: -2,
        },
        {
            originX: 'end' as const,
            originY: 'bottom' as const,
            overlayX: 'end' as const,
            overlayY: 'top' as const,
            offsetY: 2,
        },
    ];

    constructor() {
        // One open panel at a time: the registry closes this one when another
        // opens, on an outside press, or when the grid's selection moves on.
        afterRenderEffect(() => {
            if (this.isOpen()) {
                this.registry.opened(this);
            } else {
                this.registry.closed(this);
            }
        });

        // Move focus into the panel when it opens, remembering where it was.
        // (CDK's autoCapture does this too, but hands focus back
        // unconditionally on close — pulling it off the row a press on
        // another row has just focused.)
        afterRenderEffect(() => {
            const trap = this.trapFocus();
            if (!trap || !this.autoFocus()) return;
            const panel = this.panelElement()?.nativeElement;
            const active = panel?.ownerDocument.activeElement;
            if (active instanceof HTMLElement && !panel?.contains(active)) {
                this.returnFocusTo = active;
            }
            void trap.focusTrap.focusInitialElementWhenReady();
        });

        this.destroyRef.onDestroy(() => this.registry.closed(this));
    }

    /** Handle backdrop click - close without saving */
    protected onBackdropClick(): void {
        // The press that reached the backdrop normally dismissed the panel
        // through the registry already; only act if it is still open.
        if (this.registry.active === this && !this.isSaving()) {
            this.closeFromPanel();
        }
    }

    /** Handle overlay detach */
    protected onOverlayDetach(): void {
        this.registry.closed(this);
        this.returnFocusTo = null;
    }

    /**
     * Hand focus back to where it was when the panel opened. Runs while the
     * panel is still in the DOM, so the grid sees focus arrive from an
     * overlay and keeps it on the cell. A dismissal from outside skips this:
     * the press that caused it has already put focus where it belongs.
     */
    private restoreFocus(): void {
        const returnTo = this.returnFocusTo;
        this.returnFocusTo = null;
        if (returnTo?.isConnected && focusIsUnclaimed(returnTo)) {
            returnTo.focus();
        }
    }

    /** Close from inside the panel (Escape, Cancel, Tab-out): discard the edit. */
    private closeFromPanel(): void {
        this.restoreFocus();
        this.cancel.emit();
        this.closed.emit();
    }

    /** Handle panel keydown events */
    protected onPanelKeydown(event: KeyboardEvent): void {
        if (this.isSaving()) return;

        // Escape always closes the panel without saving
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            this.closeFromPanel();
        }
        // Handle Shift+Tab on first focusable element to return focus to origin
        else if (event.key === 'Tab' && event.shiftKey) {
            const target = event.target as HTMLElement;
            const firstButton = this.panelElement()?.nativeElement.querySelector('button');
            if (target === firstButton) {
                event.preventDefault();
                event.stopPropagation();
                this.requestFocusOrigin.emit();
            }
        }
        // Tab only closes if closeOnTab is true (inline editing cells)
        else if (event.key === 'Tab' && this.closeOnTab()) {
            event.preventDefault();
            event.stopPropagation();
            this.closeFromPanel();
        }
        // Arrow keys only close if closeOnArrowKeys is true (inline editing cells)
        else if (
            this.closeOnArrowKeys() &&
            (event.key === 'ArrowUp' ||
                event.key === 'ArrowDown' ||
                event.key === 'ArrowLeft' ||
                event.key === 'ArrowRight')
        ) {
            event.preventDefault();
            event.stopPropagation();
            this.closeFromPanel();
        }
    }

    /** Focus the first button in the panel (for Tab navigation from origin) */
    focusFirstButton(): void {
        const firstButton = this.panelElement()?.nativeElement.querySelector(
            'button',
        ) as HTMLElement | null;
        firstButton?.focus();
    }

    /** Handle save button click */
    protected onSaveClick(): void {
        // Guard against disabledInteractive allowing clicks on disabled buttons
        if (this.isSaving() || !this.canSave()) return;
        this.restoreFocus();
        this.save.emit();
        this.closed.emit();
    }

    /** Handle cancel button click */
    protected onCancelClick(): void {
        // Guard against disabledInteractive allowing clicks on disabled buttons
        if (this.isSaving()) return;
        this.closeFromPanel();
    }

    /** Handle undo button click (reset override) */
    protected onUndoClick(): void {
        // Guard against disabledInteractive allowing clicks on disabled buttons
        if (this.isSaving() || !this.hasOverride()) return;
        this.undo.emit();
    }

    // ==================== CellEditPanelHandle ====================

    /** @internal The cell this panel is anchored to. */
    originElement(): HTMLElement | null {
        return this.origin().elementRef.nativeElement as HTMLElement;
    }

    /** @internal Whether a node is inside the panel or its cell. */
    contains(node: Node): boolean {
        const panel = this.panelElement()?.nativeElement;
        return !!panel?.contains(node) || !!this.originElement()?.contains(node);
    }

    /** Close the panel and discard the unsaved edit — Escape's outcome. */
    dismiss(): void {
        this.cancel.emit();
        this.closed.emit();
    }

    /** @internal A save in flight holds the panel open. */
    isBusy(): boolean {
        return this.isSaving();
    }

    /**
     * @internal Backdrop panels also close when focus leaves them (arrow-key
     * navigation). Backdrop-less panels close on outside presses only, so a
     * focus change inside the grid cannot race the grid's own focus handling.
     */
    closeOnFocusOut(): boolean {
        return this.useBackdrop();
    }

    /**
     * @internal A press on empty space (the table body, the page) would leave
     * focus nowhere and the grid would scroll to recover it; hand it back to
     * the cell instead. Presses on another cell or control keep their focus.
     */
    afterOutsidePress(target: HTMLElement): void {
        if (target.closest('td, th, button, input, select, textarea, [tabindex]')) return;
        const origin = this.originElement();
        if (!origin) return;
        requestAnimationFrame(() => {
            const focusable = origin.matches('button, input, [tabindex="0"]')
                ? origin
                : origin.querySelector<HTMLElement>('button, input, [tabindex="0"]');
            (focusable ?? origin).focus();
        });
    }
}
