import { A11yModule } from '@angular/cdk/a11y';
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
                [cdkTrapFocusAutoCapture]="autoFocus()"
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
                min-width: 200px;
                max-width: 320px;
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
                    min-height: 40px;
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
export class LibCellEditPanelComponent {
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

    /** Destroy ref for cleanup */
    private destroyRef = inject(DestroyRef);

    /** Cleanup function for event listeners */
    private cleanupListeners: (() => void) | null = null;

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
        // Setup/cleanup event listeners when panel opens/closes
        afterRenderEffect(() => {
            const open = this.isOpen();
            if (open) {
                this.setupEventHandlers();
            } else {
                this.cleanupEventHandlers();
            }
        });

        // Cleanup on destroy
        this.destroyRef.onDestroy(() => {
            this.cleanupEventHandlers();
        });
    }

    /** Handle backdrop click - close without saving */
    protected onBackdropClick(): void {
        if (!this.isSaving()) {
            this.cancel.emit();
            this.closed.emit();
        }
    }

    /** Handle overlay detach */
    protected onOverlayDetach(): void {
        this.cleanupEventHandlers();
    }

    /** Handle panel keydown events */
    protected onPanelKeydown(event: KeyboardEvent): void {
        if (this.isSaving()) return;

        // Escape always closes the panel without saving
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            this.cancel.emit();
            this.closed.emit();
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
            this.cancel.emit();
            this.closed.emit();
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
            this.cancel.emit();
            this.closed.emit();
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
        this.save.emit();
        this.closed.emit();
    }

    /** Handle cancel button click */
    protected onCancelClick(): void {
        // Guard against disabledInteractive allowing clicks on disabled buttons
        if (this.isSaving()) return;
        this.cancel.emit();
        this.closed.emit();
    }

    /** Handle undo button click (reset override) */
    protected onUndoClick(): void {
        // Guard against disabledInteractive allowing clicks on disabled buttons
        if (this.isSaving() || !this.hasOverride()) return;
        this.undo.emit();
    }

    /** Setup global event handlers */
    private setupEventHandlers(): void {
        // Handle clicks outside panel - use mousedown to close before focus changes
        // This prevents focus from going to the grid's focus recovery logic
        const mousedownHandler = (event: MouseEvent) => {
            const panel = this.panelElement()?.nativeElement;
            const origin = this.origin().elementRef.nativeElement;
            const target = event.target as HTMLElement;

            if (panel && !panel.contains(target) && !origin.contains(target)) {
                if (!this.isSaving()) {
                    // Check if the click target is a cell or interactive element in a cell
                    // If so, let the click naturally focus that element
                    const clickedCell = target.closest('td, th');
                    const clickedInteractive = target.closest(
                        'button, input, select, textarea, [tabindex]',
                    );

                    // Close the panel immediately on mousedown, before focus changes
                    this.cancel.emit();
                    this.closed.emit();

                    // If the click was on a non-interactive element (like TBODY, TABLE, or empty space),
                    // return focus to the origin cell to prevent jarring scroll jumps
                    if (!clickedCell && !clickedInteractive) {
                        // Use requestAnimationFrame to run after the panel closes but before
                        // the browser's default focus handling
                        requestAnimationFrame(() => {
                            const originEl = origin as HTMLElement;
                            // Find the focusable element in the origin (button, input, etc.)
                            const focusable = originEl.querySelector(
                                'button, input, [tabindex="0"]',
                            ) as HTMLElement | null;
                            (focusable ?? originEl).focus();
                        });
                    }
                }
            }
        };

        // Handle focus moving outside panel and origin (e.g., arrow key navigation)
        const focusHandler = (_event: FocusEvent) => {
            // Skip if we're not using a backdrop - clicks handle closing instead
            // This prevents interference with grid's focus management
            if (!this.useBackdrop()) {
                return;
            }

            // Use setTimeout to let the focus settle on the new element
            setTimeout(() => {
                const panel = this.panelElement()?.nativeElement;
                const origin = this.origin().elementRef.nativeElement;
                const activeElement = document.activeElement;

                // If focus moved outside both panel and origin, close the panel
                if (panel && activeElement) {
                    const focusInPanel = panel.contains(activeElement);
                    const focusInOrigin = origin.contains(activeElement);

                    if (!focusInPanel && !focusInOrigin && !this.isSaving()) {
                        this.cancel.emit();
                        this.closed.emit();
                    }
                }
            }, 0);
        };

        document.addEventListener('mousedown', mousedownHandler, { capture: true });
        document.addEventListener('focusin', focusHandler, { capture: true });

        this.cleanupListeners = () => {
            document.removeEventListener('mousedown', mousedownHandler, { capture: true });
            document.removeEventListener('focusin', focusHandler, { capture: true });
        };
    }

    /** Cleanup event handlers */
    private cleanupEventHandlers(): void {
        this.cleanupListeners?.();
        this.cleanupListeners = null;
    }
}
