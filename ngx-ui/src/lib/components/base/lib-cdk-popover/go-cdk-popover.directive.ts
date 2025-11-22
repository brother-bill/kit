import {
    ComponentRef,
    Directive,
    ElementRef,
    EventEmitter,
    HostListener,
    Inject,
    inject,
    OnDestroy,
    TemplateRef,
    Type,
    ViewContainerRef,
    input,
    output,
    signal,
    computed,
} from '@angular/core';
import {
    ConnectedPosition,
    FlexibleConnectedPositionStrategy,
    GlobalPositionStrategy,
    Overlay,
    OverlayRef,
    ScrollStrategy,
} from '@angular/cdk/overlay';
import { ComponentPortal, TemplatePortal } from '@angular/cdk/portal';
import { filter, fromEvent, Subject } from 'rxjs';
import {
    BooleanInput,
    coerceBooleanProperty,
    coerceNumberProperty,
    NumberInput,
} from '@angular/cdk/coercion';
import { takeUntil } from 'rxjs/operators';
import {
    GoCdkPopoverContentComponent,
    PopoverPosition,
    PopoverTrigger,
    PopoverScrollStrategy,
} from './go-cdk-popover-content/go-cdk-popover-content.component';

export const TABBABLE_SELECTOR =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]):not([disabled])';
type A11yMode = 'tooltip' | 'dialog' | 'none' | 'auto';
type AutoFocus = 'none' | 'first' | 'panel';

@Directive({
    selector: '[libCdkPopover]',
    exportAs: 'libCdkPopover',
    host: {
        '(click)': 'onClick($event)',
        '(mouseenter)': 'onMouseEnter()',
        '(mouseleave)': 'onMouseLeave()',
        '(touchstart)': 'onTouchStart()',
        '(touchend)': 'onTouchEnd()',
        '(touchcancel)': 'onTouchCancel()',
        '(touchmove)': 'onTouchMove()',
        '(focus)': 'onFocus()',
        '(blur)': 'onBlur()',
        '[attr.aria-controls]': 'hostAriaControls',
        '[attr.aria-expanded]': 'hostAriaExpanded',
        '[attr.aria-haspopup]': 'hostAriaHaspopup',
        '[attr.aria-describedby]': 'hostAriaDescribedBy',
    },
})
export class GoCdkPopoverDirective implements OnDestroy {
    private overlay = inject(Overlay);
    private elementRef = inject(ElementRef);
    private viewContainerRef = inject(ViewContainerRef);
    private window = window;
    private destroy$ = new Subject<void>();

    private positionStrategy!: FlexibleConnectedPositionStrategy | GlobalPositionStrategy;
    private previousFullscreenState = false;
    private portal?:
        | ComponentPortal<GoCdkPopoverContentComponent>
        | TemplatePortal;
    private touchTimeout?: number;
    private closeTimeout?: number;
    private openTimeout?: number;
    private hoverCheckTimeout?: number;
    private tabbableElements?: HTMLElement[];
    private suppressNextFocusOpen = false;

    public overlayId = `go-cdk-popover-${Math.random()
        .toString(36)
        .substring(2, 11)}`;
    public contentComponentRef?: ComponentRef<GoCdkPopoverContentComponent>;
    public overlayRef?: OverlayRef;
    public touchTimeoutDelay = 250;
    public hoverTimeoutDelay = 100;

    // Inputs
    public content = input<string | TemplateRef<unknown> | Type<unknown>>('', {
        alias: 'libCdkPopover',
    });
    public goCdkPopoverContext = input<Record<string, unknown>>({});
    public position = input<PopoverPosition>('below');
    public align = input<'start' | 'center' | 'end'>('center');
    public fullscreen = input<boolean>(false);
    public trigger = input<PopoverTrigger>('hover');
    public panelClass = input<string | string[]>('');
    public scrollStrategy = input<PopoverScrollStrategy>('reposition');
    public goCdkPopoverOffsetX = input<number, NumberInput>(0, {
        transform: coerceNumberProperty,
    });
    public offsetX = input<number, NumberInput>(8, {
        transform: coerceNumberProperty,
    });
    public offsetY = input<number, NumberInput>(8, {
        transform: coerceNumberProperty,
    });
    public closeButtonAriaLabel = input<string>('Close popover');
    public bgColor = input<string | undefined>(undefined);
    public maxHeight = input<number | string | undefined>(undefined);
    public context = input<any>({});
    /**
     * Accessibility mode for the popover.
     * - 'auto': String content → tooltip, template content → none (component handles ARIA)
     * - 'tooltip': Force tooltip semantics with aria-describedby
     * - 'dialog': Force dialog semantics with aria-haspopup, aria-expanded, aria-controls
     * - 'none': No ARIA applied by directive, component handles all accessibility
     */
    public a11yMode = input<A11yMode>('auto');
    public ariaLabel = input<string | undefined>(undefined);
    public autoFocus = input<AutoFocus>('first');

    public disabled = input<boolean, BooleanInput>(false, {
        transform: coerceBooleanProperty,
    });
    public showDelay = input<number, NumberInput>(0, {
        transform: coerceNumberProperty,
    });
    public hideDelay = input<number, NumberInput>(0, {
        transform: coerceNumberProperty,
    });
    public showCloseButton = input<boolean, BooleanInput>(false, {
        transform: coerceBooleanProperty,
    });
    public showArrow = input<boolean, BooleanInput>(false, {
        transform: coerceBooleanProperty,
    });
    public forceFocusTrap = input<boolean, BooleanInput>(false, {
        transform: coerceBooleanProperty,
    });
    public shadow = input<boolean, BooleanInput>(false, {
        transform: coerceBooleanProperty,
    });
    public animate = input<boolean, BooleanInput>(true, {
        transform: coerceBooleanProperty,
    });

    // Output events
    public opened = output<void>();
    public closed = output<void>();

    private onClick(event: MouseEvent) {
        if (this.trigger() === 'click' && !this.disabled()) {
            event.stopPropagation();
            this.toggle();
        }
    }

    private onMouseEnter(): void {
        if (this.trigger() === 'hover' && !this.disabled()) {
            this.show();
        }
    }

    private onMouseLeave(): void {
        if (this.trigger() !== 'hover') return;

        // Cancel any pending open timeout immediately
        if (this.openTimeout) {
            clearTimeout(this.openTimeout);
            this.openTimeout = undefined;
        }

        if (this.contentComponentRef) {
            this.handleHoverableMouseLeave();
        } else {
            this.hide();
        }
    }

    private onTouchStart(): void {
        if (!this.disabled()) {
            // use a short delay to allow for long press and prevent accidental taps
            this.touchTimeout = this.window.setTimeout(() => {
                this.show();
            }, this.touchTimeoutDelay);
        }
    }

    private onTouchEnd(): void {
        this.cancelTouchTimeout();
    }

    private onTouchCancel(): void {
        this.cancelTouchTimeout();
    }

    private onTouchMove(): void {
        this.cancelTouchTimeout();
    }

    private onFocus(): void {
        if (this.disabled()) return;
        if (this.trigger() === 'hover') {
            if (this.suppressNextFocusOpen) return;
            this.show();
        }
    }

    private onBlur(): void {
        this.suppressNextFocusOpen = false;
    }

    public isInteractive(): boolean {
        if (this.overlayRef?.hasAttached()) {
            return this.getTabbableElements(this.overlayRef).length > 0;
        }
        return false;
    }

    public get shouldTrapFocus(): boolean {
        return !!this.forceFocusTrap();
    }

    // a11y role resolution + host bindings
    private isOpenSig = signal(false);
    private resolvedRole = computed<'tooltip' | 'dialog' | 'none'>(() => {
        const mode = this.a11yMode();
        if (mode === 'tooltip') return 'tooltip';
        if (mode === 'dialog') return 'dialog';
        if (mode === 'none') return 'none';

        // Auto mode: string content = tooltip, template = none (component handles ARIA)
        const content = this.content();
        if (typeof content === 'string') {
            return 'tooltip';
        }
        return 'none';
    });
    private isModal = computed<boolean>(
        () => this.forceFocusTrap() && this.trigger() === 'click',
    );

    get hostAriaControls() {
        return this.resolvedRole() === 'dialog' && this.isOpenSig()
            ? this.overlayId
            : null;
    }
    get hostAriaExpanded() {
        if (this.resolvedRole() === 'dialog' && this.trigger() !== 'hover') {
            return String(this.isOpenSig());
        }
        return null;
    }
    get hostAriaHaspopup() {
        return this.resolvedRole() === 'dialog' ? 'dialog' : null;
    }
    get hostAriaDescribedBy() {
        return this.resolvedRole() === 'tooltip' && this.isOpenSig()
            ? this.overlayId
            : null;
    }

    public ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
        this.close();
        this.clearAllTimeouts();
    }

    public show(delay = this.showDelay()): void {
        if (this.disabled() || this.isOpen() || !this.content()) {
            return;
        }

        this.clearAllTimeouts();

        if (delay > 0) {
            this.openTimeout = this.window.setTimeout(() => {
                this.openTimeout = undefined;
                this.show(0);
            }, delay);
            return;
        }

        this.overlayRef = this.createOverlay();
        this.portal = this.createPortal();

        // set z-index to be higher than legacy 1050 z-index overlays
        const overlayContainer = document.querySelector(
            '.cdk-overlay-container',
        );
        overlayContainer?.classList.add('popover-high-z');

        this.contentComponentRef = this.overlayRef.attach(this.portal);
        if (!this.contentComponentRef) {
            console.error('Failed to attach content component to overlay');
            return;
        }
        this.configureContent(this.contentComponentRef);
        this.isOpenSig.set(true);
        this.opened.emit();
    }

    public hide(delay = this.hideDelay()): void {
        if (this.openTimeout) {
            this.window.clearTimeout(this.openTimeout);
            this.openTimeout = undefined;
        }

        if (this.closeTimeout) {
            this.window.clearTimeout(this.closeTimeout);
            this.closeTimeout = undefined;
        }

        if (!this.isOpen()) {
            return;
        }

        if (delay > 0) {
            this.closeTimeout = this.window.setTimeout(() => {
                this.closeTimeout = undefined;
                this.hide(0);
            }, delay);
            return;
        }

        this.close();
    }

    public toggle(): void {
        if (this.isOpen()) {
            this.hide();
        } else {
            this.show();
        }
    }

    @HostListener('window:resize')
    onWindowResize(): void {
        // Update position strategy if fullscreen state changed while overlay is open
        if (this.isOpen() && this.fullscreen() !== this.previousFullscreenState) {
            this.previousFullscreenState = this.fullscreen();
            this.updatePositionStrategy();
        }
    }

    private updatePositionStrategy(): void {
        if (!this.overlayRef) return;

        // Create new position strategy
        this.positionStrategy = this.getPositionStrategy();

        // Update the overlay's position strategy
        this.overlayRef.updatePositionStrategy(this.positionStrategy);

        // Apply the new strategy
        this.positionStrategy.apply();
    }

    public isOpen(): boolean {
        return !!this.overlayRef?.hasAttached();
    }

    private async close(): Promise<void> {
        const overlayContainer = document.querySelector(
            '.cdk-overlay-container',
        );
        overlayContainer?.classList.remove('popover-high-z');

        // Trigger leave animation if component exists
        if (this.contentComponentRef) {
            await this.contentComponentRef.instance.animateOut();
            this.contentComponentRef.destroy();
            this.contentComponentRef = undefined;
        }

        if (this.overlayRef) {
            this.overlayRef.dispose();
            this.overlayRef = undefined;
        }

        this.portal = undefined;
        this.tabbableElements = undefined;
        this.suppressNextFocusOpen = false;
        this.isOpenSig.set(false);
        this.closed.emit();
    }

    private clearAllTimeouts(): void {
        if (this.touchTimeout) {
            this.window.clearTimeout(this.touchTimeout);
            this.touchTimeout = undefined;
        }
        if (this.closeTimeout) {
            this.window.clearTimeout(this.closeTimeout);
            this.closeTimeout = undefined;
        }
        if (this.openTimeout) {
            this.window.clearTimeout(this.openTimeout);
            this.openTimeout = undefined;
        }
        if (this.hoverCheckTimeout) {
            this.window.clearTimeout(this.hoverCheckTimeout);
            this.hoverCheckTimeout = undefined;
        }
    }

    private cancelTouchTimeout(): void {
        if (this.touchTimeout) {
            this.window.clearTimeout(this.touchTimeout);
            this.touchTimeout = undefined;
        }

        if (this.isOpen() && this.trigger() === 'hover') {
            this.hide(500); // Longer delay on touch devices
        }
    }

    private handleHoverableMouseLeave(): void {
        const contentEl = this.contentComponentRef?.location.nativeElement;
        if (!contentEl) return;

        this.hoverCheckTimeout = this.window.setTimeout(() => {
            this.hoverCheckTimeout = undefined;
            if (
                !contentEl.matches(':hover') &&
                !this.elementRef.nativeElement.matches(':hover')
            ) {
                this.hide();
            }
        }, this.hoverTimeoutDelay);
    }

    private isTopmostFocusedContainer(): boolean {
        const activeElement = this.window.document.activeElement;
        return !!(
            activeElement &&
            this.overlayRef?.overlayElement.contains(activeElement)
        );
    }

    private getTabbableElements(overlayRef: OverlayRef): HTMLElement[] {
        return Array.from(
            overlayRef.overlayElement.querySelectorAll(TABBABLE_SELECTOR),
        ) as HTMLElement[];
    }

    private createOverlay(): OverlayRef {
        if (this.overlayRef) {
            return this.overlayRef;
        }

        this.positionStrategy = this.getPositionStrategy();
        const scrollStrategy = this.getScrollStrategy();

        const overlayRef = this.overlay.create({
            positionStrategy: this.positionStrategy,
            scrollStrategy,
            hasBackdrop: this.trigger() === 'click',
            backdropClass: 'cdk-overlay-transparent-backdrop',
            panelClass: this.panelClass(),
        });

        this.setupTriggerAndOverlayEvents(overlayRef);

        return overlayRef;
    }

    private setupTriggerAndOverlayEvents(overlayRef: OverlayRef): void {
        if (this.trigger() === 'hover') {
            // Don't rely on backdropClick for hover popovers. Backdrop messes with pointer events
            fromEvent<PointerEvent>(this.window.document, 'pointerdown')
                .pipe(
                    takeUntil(this.destroy$),
                    takeUntil(overlayRef.detachments()),
                    // click outside both trigger and overlay
                    filter(ev => {
                        const t = ev.target as Node;
                        return (
                            !this.elementRef.nativeElement.contains(t) &&
                            !overlayRef.overlayElement.contains(t)
                        );
                    }),
                )
                .subscribe(() => this.hide());
        } else {
            overlayRef
                .backdropClick()
                .pipe(
                    takeUntil(this.destroy$),
                    takeUntil(overlayRef.detachments()),
                )
                .subscribe(() => this.hide());
        }

        this.setupKeyboardEvents(overlayRef);
    }

    private setupKeyboardEvents(overlayRef: OverlayRef): void {
        fromEvent<KeyboardEvent>(overlayRef.overlayElement, 'keydown', {
            capture: true,
        })
            .pipe(takeUntil(this.destroy$), takeUntil(overlayRef.detachments()))
            .subscribe((event: KeyboardEvent) => {
                this.handleOverlayKeyboardEvent(event, overlayRef);
            });

        fromEvent<KeyboardEvent>(this.elementRef.nativeElement, 'keydown', {
            capture: true,
        })
            .pipe(takeUntil(this.destroy$), takeUntil(overlayRef.detachments()))
            .subscribe(event => {
                this.handleTriggerKeyboardEvent(event, overlayRef);
            });
    }

    private handleTriggerKeyboardEvent(
        event: KeyboardEvent,
        overlayRef: OverlayRef,
    ): void {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            this.hide(0);
            return;
        }

        if (event.key === 'Tab') {
            const tabbables = this.getTabbableElements(overlayRef);
            if (event.shiftKey) {
                // Shift+Tab off the trigger -> close
                this.hide(0);
                return;
            }

            // Forward Tab:
            if (tabbables.length > 0) {
                const first = tabbables[0];
                if (first) {
                    event.preventDefault(); // don't skip past the overlay
                    first.focus();
                }
            } else {
                // No interactive content -> close and let Tab proceed
                this.hide(0);
            }
        }
    }

    private handleOverlayKeyboardEvent(
        event: KeyboardEvent,
        overlayRef: OverlayRef,
    ): void {
        if (event.key === 'Escape') {
            if (this.isTopmostFocusedContainer()) {
                event.preventDefault();
                event.stopPropagation();
                this.hide();
                this.suppressNextFocusOpen = true;
                this.elementRef.nativeElement.focus();
            }
        }

        if (event.key === 'Tab') {
            const focusedElement = this.window.document.activeElement;
            if (
                !focusedElement ||
                !this.overlayRef?.overlayElement.contains(focusedElement)
            ) {
                return;
            }

            this.tabbableElements = this.getTabbableElements(overlayRef);
            const isShiftTab = event.shiftKey;
            const firstTabbable = this.tabbableElements[0];
            const lastTabbable =
                this.tabbableElements[this.tabbableElements.length - 1];

            if (isShiftTab && focusedElement === firstTabbable) {
                // Shift+Tab on first element - close and focus previous element
                event.preventDefault();
                this.hide();
                const prevElement = this.getPreviousTabbableElement();
                if (prevElement) {
                    prevElement.focus();
                }
            } else if (!isShiftTab && focusedElement === lastTabbable) {
                // Tab on last element - close and focus next element
                event.preventDefault();
                this.hide();
                const nextElement = this.getNextTabbableElement();
                if (nextElement) {
                    nextElement.focus();
                }
            }
        }
    }

    private getNextTabbableElement(): HTMLElement | null {
        const tabbableElements = Array.from(
            this.window.document.querySelectorAll(TABBABLE_SELECTOR),
        ) as HTMLElement[];
        const visibleTabbableElements = tabbableElements.filter(el =>
            this.isElementVisible(el),
        );
        const triggerIndex = visibleTabbableElements.indexOf(
            this.elementRef.nativeElement,
        );

        return triggerIndex >= 0 &&
            triggerIndex < visibleTabbableElements.length - 1
            ? visibleTabbableElements[triggerIndex + 1]
            : null;
    }

    private getPreviousTabbableElement(): HTMLElement | null {
        const tabbableElements = Array.from(
            this.window.document.querySelectorAll(TABBABLE_SELECTOR),
        ) as HTMLElement[];
        const visibleTabbableElements = tabbableElements.filter(el =>
            this.isElementVisible(el),
        );
        const triggerIndex = visibleTabbableElements.indexOf(
            this.elementRef.nativeElement,
        );

        return triggerIndex > 0
            ? visibleTabbableElements[triggerIndex - 1]
            : null;
    }

    private isElementVisible(el: HTMLElement): boolean {
        const style = this.window.getComputedStyle(el);
        return (
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            !el.hasAttribute('disabled') &&
            el.tabIndex >= 0
        );
    }

    private createPortal():
        | ComponentPortal<GoCdkPopoverContentComponent>
        | TemplatePortal {
        return this.portal
            ? this.portal
            : new ComponentPortal(
                  GoCdkPopoverContentComponent,
                  this.viewContainerRef,
              );
    }

    private configureContent(
        contentComponentRef: ComponentRef<GoCdkPopoverContentComponent>,
    ): void {
        const instance = contentComponentRef.instance;
        contentComponentRef.setInput('id', this.overlayId);
        contentComponentRef.setInput('context', this.context());
        contentComponentRef.setInput(
            'panelClass',
            (this.panelClass() as string) ?? '',
        );
        contentComponentRef.setInput('showCloseButton', this.showCloseButton());
        contentComponentRef.setInput(
            'closeButtonAriaLabel',
            this.closeButtonAriaLabel(),
        );
        contentComponentRef.setInput('showArrow', this.showArrow());
        contentComponentRef.setInput(
            'arrowPosition',
            `arrow-${this.position()}`,
        );
        contentComponentRef.setInput(
            'isClickTriggered',
            this.trigger() === 'click',
        );
        contentComponentRef.setInput('isInteractive', this.isInteractive());
        contentComponentRef.setInput('shouldTrapFocus', this.isModal());
        contentComponentRef.setInput('bgColor', this.bgColor());
        contentComponentRef.setInput('shadow', this.shadow());
        contentComponentRef.setInput('maxContentHeight', this.maxHeight());
        contentComponentRef.setInput('animate', this.animate());

        // a11y role/name - only set if not 'none' (component handles ARIA)
        const role = this.resolvedRole();
        if (role !== 'none') {
            contentComponentRef.setInput('role', role);
            contentComponentRef.setInput('ariaModal', this.isModal());
            contentComponentRef.setInput('ariaLabel', this.ariaLabel());
        }

        // Set content based on type
        const c = this.content();
        if (c instanceof TemplateRef) {
            contentComponentRef.setInput('contentTemplate', c);
        } else if (typeof c === 'string') {
            contentComponentRef.setInput('contentText', c);
        } else {
            contentComponentRef.setInput(
                'contentComponent',
                c as Type<unknown>,
            );
        }

        instance.updateContent();

        if (this.showCloseButton()) {
            instance.closed
                .pipe(
                    takeUntil(this.destroy$),
                    takeUntil(this.overlayRef!.detachments()),
                )
                .subscribe(() => {
                    this.hide();
                    this.suppressNextFocusOpen = true;
                    this.elementRef.nativeElement.focus();
                });
        }

        if (this.trigger() === 'hover') {
            this.setupContentHoverEvents(contentComponentRef);
        }

        // Only subscribe to position changes for flexible connected strategy
        // Global strategy doesn't emit position changes
        if (this.positionStrategy instanceof FlexibleConnectedPositionStrategy) {
            this.positionStrategy.positionChanges
                .pipe(
                    takeUntil(this.destroy$),
                    takeUntil(this.overlayRef!.detachments()),
                )
                .subscribe(change => {
                    const newArrow = this.connectionPairToArrow(
                        change.connectionPair,
                    );
                    if (
                        contentComponentRef &&
                        contentComponentRef.instance.arrowPosition() !== newArrow
                    ) {
                        contentComponentRef.setInput('arrowPosition', newArrow);
                        contentComponentRef.instance.updateContent();
                    }

                    // Calculate dynamic arrow offset for non-centered alignments
                    if (this.showArrow() && this.align() !== 'center') {
                        this.updateArrowOffset();
                    }
                });
        }

        // Non-modal dialog: optional autofocus (skip for 'none' mode - component handles focus)
        if (role === 'dialog' && !this.isModal()) {
            const overlayEl = this.overlayRef!.overlayElement;
            const tabbables = this.getTabbableElements(this.overlayRef!);
            const mode = this.autoFocus();
            queueMicrotask(() => {
                if (mode === 'first' && tabbables[0]) tabbables[0].focus();
                else if (mode === 'panel') {
                    overlayEl.tabIndex = -1;
                    overlayEl.focus();
                }
            });
        }
    }

    private connectionPairToArrow(pair: ConnectedPosition): string {
        // Horizontal
        if (pair.overlayX === 'start' && pair.originX === 'end')
            return 'arrow-after';
        if (pair.overlayX === 'end' && pair.originX === 'start')
            return 'arrow-before';
        // Vertical
        if (pair.overlayY === 'top' && pair.originY === 'bottom')
            return 'arrow-below';
        return 'arrow-above';
    }

    private updateArrowOffset(): void {
        if (!this.overlayRef) return;

        const triggerRect = this.elementRef.nativeElement.getBoundingClientRect();
        const overlayRect = this.overlayRef.overlayElement.getBoundingClientRect();
        const arrowElement = this.overlayRef.overlayElement.querySelector('.go-cdk-popover-arrow') as HTMLElement;

        if (!arrowElement) return;

        const position = this.position();

        // For above/below positions, calculate horizontal offset
        if (position === 'above' || position === 'below') {
            const triggerCenterX = triggerRect.left + triggerRect.width / 2;
            const overlayLeft = overlayRect.left;
            const offsetFromLeft = triggerCenterX - overlayLeft;

            // Apply the offset (arrow uses translateX(-50%) by default, so we set left position)
            arrowElement.style.left = `${offsetFromLeft}px`;
        }
        // For left/right/before/after positions, calculate vertical offset
        else {
            const triggerCenterY = triggerRect.top + triggerRect.height / 2;
            const overlayTop = overlayRect.top;
            const offsetFromTop = triggerCenterY - overlayTop;

            // Apply the offset (arrow uses translateY(-50%) by default, so we set top position)
            arrowElement.style.top = `${offsetFromTop}px`;
        }
    }

    private setupContentHoverEvents(
        contentComponentRef: ComponentRef<GoCdkPopoverContentComponent>,
    ): void {
        const contentEl = contentComponentRef.location.nativeElement;

        fromEvent<MouseEvent>(contentEl, 'mouseenter')
            .pipe(
                takeUntil(this.destroy$),
                takeUntil(this.overlayRef!.detachments()),
            )
            .subscribe(() => {
                if (this.closeTimeout) {
                    this.window.clearTimeout(this.closeTimeout);
                    this.closeTimeout = undefined;
                }
                if (this.hoverCheckTimeout) {
                    this.window.clearTimeout(this.hoverCheckTimeout);
                    this.hoverCheckTimeout = undefined;
                }
            });

        fromEvent<MouseEvent>(contentEl, 'mouseleave')
            .pipe(
                takeUntil(this.destroy$),
                takeUntil(this.overlayRef!.detachments()),
            )
            .subscribe(() => {
                if (!this.elementRef.nativeElement.matches(':hover')) {
                    this.hide();
                }
            });
    }

    private getPositionStrategy(): FlexibleConnectedPositionStrategy | GlobalPositionStrategy {
        // Use global position strategy for fullscreen mode
        if (this.fullscreen()) {
            return this.overlay
                .position()
                .global()
                .centerHorizontally()
                .centerVertically();
        }

        // Use flexible connected position strategy for normal mode
        const positions = this.getPositions();

        return this.overlay
            .position()
            .flexibleConnectedTo(this.elementRef)
            .withPositions(positions)
            .withViewportMargin(8)
            .withFlexibleDimensions(false)
            .withPush(true);
    }

    private getPositions(): ConnectedPosition[] {
        const offsetX = this.offsetX();
        const offsetY = this.offsetY();
        const arrowOffset = this.showArrow() ? 12 : 0;
        const align = this.align();

        // For vertical positions (above/below), determine horizontal alignment
        const horizontalAlign = align === 'center' ? 'center' : align;

        // For horizontal positions (left/right/before/after), always center vertically
        const verticalAlign = 'center';

        const positions: Record<PopoverPosition, ConnectedPosition[]> = {
            above: [
                {
                    originX: horizontalAlign,
                    originY: 'top',
                    overlayX: horizontalAlign,
                    overlayY: 'bottom',
                    offsetY: -(offsetY + arrowOffset),
                    offsetX: 0,
                },
                {
                    originX: horizontalAlign,
                    originY: 'bottom',
                    overlayX: horizontalAlign,
                    overlayY: 'top',
                    offsetY: offsetY + arrowOffset,
                    offsetX: 0,
                },
            ],
            below: [
                {
                    originX: horizontalAlign,
                    originY: 'bottom',
                    overlayX: horizontalAlign,
                    overlayY: 'top',
                    offsetY: offsetY + arrowOffset,
                    offsetX: 0,
                },
                {
                    originX: horizontalAlign,
                    originY: 'top',
                    overlayX: horizontalAlign,
                    overlayY: 'bottom',
                    offsetY: -(offsetY + arrowOffset),
                    offsetX: 0,
                },
            ],
            before: [
                {
                    originX: 'start',
                    originY: 'center',
                    overlayX: 'end',
                    overlayY: 'center',
                    offsetX: -(offsetX + arrowOffset),
                },
                {
                    originX: 'end',
                    originY: 'center',
                    overlayX: 'start',
                    overlayY: 'center',
                    offsetX: offsetX + arrowOffset,
                },
            ],
            after: [
                {
                    originX: 'end',
                    originY: 'center',
                    overlayX: 'start',
                    overlayY: 'center',
                    offsetX: offsetX + arrowOffset,
                },
                {
                    originX: 'start',
                    originY: 'center',
                    overlayX: 'end',
                    overlayY: 'center',
                    offsetX: -(offsetX + arrowOffset),
                },
            ],
            left: [
                {
                    originX: 'start',
                    originY: 'center',
                    overlayX: 'end',
                    overlayY: 'center',
                    offsetX: -(offsetX + arrowOffset),
                },
                {
                    originX: 'end',
                    originY: 'center',
                    overlayX: 'start',
                    overlayY: 'center',
                    offsetX: offsetX + arrowOffset,
                },
            ],
            right: [
                {
                    originX: 'end',
                    originY: 'center',
                    overlayX: 'start',
                    overlayY: 'center',
                    offsetX: offsetX + arrowOffset,
                },
                {
                    originX: 'start',
                    originY: 'center',
                    overlayX: 'end',
                    overlayY: 'center',
                    offsetX: -(offsetX + arrowOffset),
                },
            ],
        };

        return positions[this.position()] || positions.below;
    }

    private getScrollStrategy(): ScrollStrategy {
        if (this.isModal()) return this.overlay.scrollStrategies.block();
        switch (this.scrollStrategy()) {
            case 'noop':
                return this.overlay.scrollStrategies.noop();
            case 'reposition':
                return this.overlay.scrollStrategies.reposition();
            case 'close':
                return this.overlay.scrollStrategies.close();
            case 'block':
            default:
                return this.overlay.scrollStrategies.block();
        }
    }
}
