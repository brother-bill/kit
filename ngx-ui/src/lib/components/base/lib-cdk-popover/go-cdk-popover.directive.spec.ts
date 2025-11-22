// // eslint-disable-next-line max-classes-per-file
// import { ComponentFixture, fakeAsync, TestBed, tick, waitForAsync, flush } from '@angular/core/testing';
// import { By } from '@angular/platform-browser';
// import { Component, TemplateRef, ViewChild } from '@angular/core';
// import { OverlayContainer, OverlayModule } from '@angular/cdk/overlay';
// import { NoopAnimationsModule } from '@angular/platform-browser/animations';
// import { GoCdkPopoverDirective, TABBABLE_SELECTOR } from './go-cdk-popover.directive';
// import {
// 	GoCdkPopoverContentComponent,
// 	PopoverPosition,
// 	PopoverScrollStrategy,
// 	PopoverTrigger
// } from './go-cdk-popover-content/go-cdk-popover-content.component';
// import { NgIf } from '@angular/common';
//
// @Component({
// 	selector: 'test-content',
// 	template: '<div class="test-component-content">Test Component Content</div>',
// 	standalone: true
// })
// export class TestContentComponent {}
//
// @Component({
// 	template: `
// 		<div class="test-container">
// 			<button
// 				id="simple-trigger"
// 				class="centered-trigger"
// 				[goCdkPopover]="simpleContent"
// 				[goCdkPopoverContext]="context"
// 				[goCdkPopoverPosition]="position"
// 				[goCdkPopoverTrigger]="trigger"
// 				[goCdkPopoverShowCloseButton]="showCloseButton"
// 				[goCdkPopoverPanelClass]="panelClass"
// 				[goCdkPopoverScrollStrategy]="scrollStrategy"
// 				[goCdkPopoverOffsetX]="offsetX"
// 				[goCdkPopoverOffsetY]="offsetY"
// 				[goCdkPopoverCloseButtonAriaLabel]="closeButtonAriaLabel"
// 				[goCdkPopoverBgColor]="bgColor"
// 				[goCdkPopoverDisabled]="disabled"
// 				[goCdkPopoverShowDelay]="showDelay"
// 				[goCdkPopoverHideDelay]="hideDelay"
// 				[goCdkPopoverShowArrow]="showArrow"
// 				[goCdkPopoverForceFocusTrap]="forceFocusTrap"
// 				[goCdkPopoverMaxHeight]="maxHeight"
// 				[goCdkPopoverShadow]="shadow"
// 				(goCdkPopoverOpened)="onOpened()"
// 				(goCdkPopoverClosed)="onClosed()"
// 				#popoverDirective="goCdkPopover">
// 				{{ buttonText }}
// 			</button>
// 			<!-- needed only for specific tests -->
// 			<button
// 				*ngIf="showExtraTriggers"
// 				id="template-trigger"
// 				class="centered-trigger"
// 				[goCdkPopover]="templateContent"
// 				[goCdkPopoverContext]="context"
// 				[goCdkPopoverTrigger]="trigger">
// 				Template Trigger
// 			</button>
// 			<button
// 				*ngIf="showExtraTriggers"
// 				id="component-trigger"
// 				class="centered-trigger"
// 				[goCdkPopover]="TestContentComponent"
// 				[goCdkPopoverTrigger]="trigger">
// 				Component Trigger
// 			</button>
// 		</div>
// 		<ng-template #templateContent let-data="data">
// 			<div class="template-content">
// 				<h3>{{ data?.title }}</h3>
// 				<p>{{ data?.message }}</p>
// 				<button class="interactive-button">Click me</button>
// 			</div>
// 		</ng-template>
// 	`,
// 	styles: [`
// 		.test-container {
// 			position: fixed;
// 			top: 0;
// 			left: 0;
// 			width: 100vw;
// 			height: 100vh;
// 			display: flex;
// 			flex-direction: column;
// 			justify-content: center;
// 			align-items: center;
// 			gap: 20px;
// 			background: rgba(255, 255, 255, 0.01);
// 			z-index: 1;
// 		}
// 		.centered-trigger {
// 			position: relative;
// 			padding: 12px 24px;
// 			margin: 10px;
// 			background: #f0f0f0;
// 			border: 1px solid #ccc;
// 			border-radius: 4px;
// 			cursor: pointer;
// 		}
// 		.centered-trigger:hover {
// 			background: #e0e0e0;
// 		}
// 	`],
// 	imports: [GoCdkPopoverDirective, NgIf]
// })
// export class GoCdkPopoverTestComponent {
// 	@ViewChild('popoverDirective', { static: true }) public popoverDirective!: GoCdkPopoverDirective;
// 	@ViewChild('templateContent', { static: true }) public templateContent!: TemplateRef<any>;
// 	public TestContentComponent = TestContentComponent;
// 	public simpleContent = 'Simple popover content';
// 	public context = { data: { title: 'Test Title', message: 'Test Message' } };
// 	public position: PopoverPosition = 'below';
// 	public trigger: PopoverTrigger = 'hover';
// 	public panelClass: string | string[] = '';
// 	public scrollStrategy: PopoverScrollStrategy = 'reposition';
// 	public offsetX = 0;
// 	public offsetY = 8;
// 	public closeButtonAriaLabel = 'Close popover';
// 	public bgColor?: string;
// 	public disabled = false;
// 	public showDelay = 0;
// 	public hideDelay = 0;
// 	public showCloseButton = false;
// 	public showArrow = false;
// 	public forceFocusTrap = false;
// 	public maxHeight?: number | string;
// 	public shadow = false;
// 	public buttonText = 'Click me';
// 	public showExtraTriggers = false;
// 	public openedCount = 0;
// 	public closedCount = 0;
// 	public onOpened (): void {
// 		this.openedCount++;
// 	}
// 	public onClosed (): void {
// 		this.closedCount++;
// 	}
// }
//
// describe('GoCdkPopoverDirective', () => {
// 	let component: GoCdkPopoverTestComponent;
// 	let fixture: ComponentFixture<GoCdkPopoverTestComponent>;
// 	let overlayContainer: OverlayContainer;
// 	let overlayContainerElement: HTMLElement;
//
// 	beforeEach(waitForAsync(() => {
// 		TestBed.configureTestingModule({
// 			imports: [
// 				NoopAnimationsModule,
// 				OverlayModule,
// 				GoCdkPopoverDirective,
// 				GoCdkPopoverContentComponent,
// 				GoCdkPopoverTestComponent,
// 				TestContentComponent
// 			],
// 			providers: [
// 				{ provide: 'Window', useValue: window } // meh
// 			]
// 		}).compileComponents();
// 	}));
//
// 	beforeEach(() => {
// 		fixture = TestBed.createComponent(GoCdkPopoverTestComponent);
// 		component = fixture.componentInstance;
// 		overlayContainer = TestBed.inject(OverlayContainer);
// 		overlayContainerElement = overlayContainer.getContainerElement();
// 		fixture.detectChanges();
// 	});
//
// 	afterEach(() => {
// 		overlayContainer.ngOnDestroy();
// 	});
//
// 	function getPopoverContentElement (): HTMLElement | null {
// 		return overlayContainerElement.querySelector('.go-cdk-popover-panel');
// 	}
//
// 	function getTriggerElement (id = 'simple-trigger'): HTMLElement {
// 		return fixture.nativeElement.querySelector(`#${id}`);
// 	}
//
// 	function cleanup (): void {
// 		component?.popoverDirective.hide();
// 		flush();
// 	}
//
// 	function expectPopoverState (shouldBeOpen: boolean, expectedContent?: string): void {
// 		const popoverContent = getPopoverContentElement();
// 		if (shouldBeOpen) {
// 			expect(popoverContent).toBeTruthy();
// 			if (expectedContent) {
// 				expect(popoverContent!.textContent).toContain(expectedContent);
// 			}
// 		} else {
// 			expect(popoverContent).toBeFalsy();
// 		}
// 	}
//
// 	describe('Hover trigger', () => {
// 		it('should respect hideDelay', fakeAsync(() => {
// 			component.hideDelay = 300;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
// 			trigger.dispatchEvent(new Event('mouseenter'));
// 			tick();
// 			fixture.detectChanges();
//
// 			trigger.dispatchEvent(new Event('mouseleave'));
// 			tick(150);
// 			fixture.detectChanges();
// 			expect(getPopoverContentElement()).toBeTruthy();
//
// 			tick(150);
// 			fixture.detectChanges();
// 			flush();
//
// 			expect(getPopoverContentElement()).toBeFalsy();
// 		}));
//
// 		it('should respect showDelay', fakeAsync(() => {
// 			component.showDelay = 500;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
// 			trigger.dispatchEvent(new Event('mouseenter'));
// 			tick(250);
// 			fixture.detectChanges();
// 			expect(getPopoverContentElement()).toBeFalsy();
//
// 			tick(250);
// 			fixture.detectChanges();
// 			expect(getPopoverContentElement()).toBeTruthy();
//
// 			cleanup();
// 		}));
//
// 		it('should show non interactive hover popover on keyboard focus and hide when tabbing past', fakeAsync(() => {
// 			component.trigger = 'hover';
// 			component.showCloseButton = false;
// 			component.simpleContent = 'Plain text only';
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement('simple-trigger');
//
// 			trigger.dispatchEvent(new Event('focus'));
// 			tick();
// 			expectPopoverState(true);
//
// 			const tabEvent = new KeyboardEvent('keydown', {
// 				key: 'Tab',
// 				bubbles: true,
// 				cancelable: true
// 			});
// 			spyOn(tabEvent, 'preventDefault').and.callThrough(); // should NOT be called for "no tabbables"
// 			trigger.dispatchEvent(tabEvent);
//
// 			tick();
// 			flush();
//
// 			expect(tabEvent.preventDefault).not.toHaveBeenCalled();
// 			expectPopoverState(false);
// 		}));
//
// 		it('should keep popover open when hoverable and mouse moves between trigger and content', fakeAsync(() => {
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
// 			trigger.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
// 			tick();
// 			fixture.detectChanges();
//
// 			const contentEl: HTMLElement = component.popoverDirective
// 				.contentComponentRef!.location.nativeElement;
// 			expectPopoverState(true);
//
// 			// Move off trigger
// 			trigger.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
// 			tick(50);
//
// 			// Move onto content before timeout
// 			contentEl.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
// 			tick();
// 			expectPopoverState(true);
//
// 			// Move off content
// 			contentEl.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
// 			tick(100);
// 			expectPopoverState(false);
// 		}));
//
// 		it('should cancel hide delay when re-entering content', fakeAsync(() => {
// 			component.hideDelay = 200;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
// 			trigger.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
// 			tick();
// 			expectPopoverState(true);
//
// 			const contentEl: HTMLElement = component.popoverDirective
// 				.contentComponentRef!.location.nativeElement;
//
// 			trigger.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
// 			tick(100); // Half of hideDelay
//
// 			contentEl.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
// 			tick(500); // Well past hideDelay
// 			expectPopoverState(true); // Should still be open
// 			cleanup();
// 		}));
// 	});
//
// 	describe('Click trigger', () => {
// 		beforeEach(() => {
// 			component.trigger = 'click';
// 			fixture.detectChanges();
// 		});
//
// 		it('should toggle popover on click', fakeAsync(() => {
// 			const trigger = getTriggerElement();
//
// 			trigger.click();
// 			tick();
// 			expectPopoverState(true);
//
// 			trigger.click();
// 			tick();
// 			flush();
// 			expectPopoverState(false);
// 		}));
//
// 		it('should handle backdrop click', fakeAsync(() => {
// 			const trigger = getTriggerElement();
//
// 			fixture.detectChanges();
// 			trigger.click();
// 			tick();
// 			expectPopoverState(true);
//
// 			const backdrop = overlayContainerElement.querySelector('.cdk-overlay-backdrop');
// 			backdrop!.dispatchEvent(new Event('click'));
// 			tick();
// 			flush();
// 			expectPopoverState(false);
// 		}));
//
// 		it('should close on ESC key when popover is topmost', fakeAsync(() => {
// 			const trigger = getTriggerElement();
// 			trigger.click();
// 			tick();
// 			fixture.detectChanges();
// 			expectPopoverState(true);
//
// 			const escEvent = new KeyboardEvent('keydown', {
// 				key: 'Escape',
// 				bubbles: true,
// 				cancelable: true
// 			});
// 			trigger.dispatchEvent(escEvent);
// 			flush();
// 			expectPopoverState(false);
// 		}));
// 	});
//
// 	it('should handle touch interactions correctly', fakeAsync(() => {
// 		const trigger = getTriggerElement();
//
// 		// touchstart opens after delay
// 		trigger.dispatchEvent(new Event('touchstart'));
// 		tick(100);
// 		expectPopoverState(false);
// 		tick(150);
// 		expectPopoverState(true);
// 		cleanup();
//
// 		// touchend cancels
// 		trigger.dispatchEvent(new Event('touchstart'));
// 		tick(100);
// 		trigger.dispatchEvent(new Event('touchend'));
// 		tick(200);
// 		expectPopoverState(false);
//
// 		// touchmove cancels
// 		trigger.dispatchEvent(new Event('touchstart'));
// 		tick(100);
// 		trigger.dispatchEvent(new Event('touchmove'));
// 		tick(200);
// 		expectPopoverState(false);
//
// 		// touchcancel cancels
// 		trigger.dispatchEvent(new Event('touchstart'));
// 		tick(100);
// 		trigger.dispatchEvent(new Event('touchcancel'));
// 		tick(200);
// 		expectPopoverState(false);
// 	}));
//
// 	it('should handle different scroll strategies', fakeAsync(() => {
// 		const strategies: PopoverScrollStrategy[] = ['noop', 'reposition', 'close'];
// 		strategies.forEach((strategy) => {
// 			component.scrollStrategy = strategy;
// 			fixture.detectChanges();
// 			component.popoverDirective.show();
// 			tick();
// 			expectPopoverState(true);
// 			cleanup();
// 		});
// 	}));
//
// 	it('should not show when disabled', fakeAsync(() => {
// 		component.disabled = true;
// 		fixture.detectChanges();
//
// 		const trigger = getTriggerElement();
// 		trigger.dispatchEvent(new Event('mouseenter'));
// 		trigger.click();
// 		component.popoverDirective.show();
// 		tick();
// 		expectPopoverState(false);
// 		flush();
// 	}));
//
// 	it('should handle close button functionality', fakeAsync(() => {
// 		component.showCloseButton = true;
// 		component.closeButtonAriaLabel = 'Custom close';
// 		component.trigger = 'click';
// 		fixture.detectChanges();
//
// 		const trigger = getTriggerElement();
// 		trigger.click();
// 		tick();
// 		fixture.detectChanges();
//
// 		const closeButton = overlayContainerElement.querySelector('.go-cdk-popover-close') as HTMLElement;
// 		expect(closeButton).toBeTruthy();
// 		expect(closeButton.getAttribute('aria-label')).toBe('Custom close');
//
// 		closeButton.click();
// 		tick();
// 		flush();
// 		expectPopoverState(false);
// 	}));
//
// 	it('should emit opened and closed events', fakeAsync(() => {
// 		expect(component.openedCount).toBe(0);
// 		expect(component.closedCount).toBe(0);
//
// 		component.popoverDirective.show();
// 		tick();
// 		expect(component.openedCount).toBe(1);
//
// 		component.popoverDirective.hide();
// 		tick();
// 		flush();
// 		expect(component.closedCount).toBe(1);
// 	}));
//
// 	it('should create the directive and set ARIA attributes correctly', () => {
// 		const directive = fixture.debugElement.query(By.directive(GoCdkPopoverDirective));
// 		expect(directive).toBeTruthy();
// 		expect(component.popoverDirective).toBeTruthy();
//
// 		const trigger = getTriggerElement();
// 		expect(trigger.getAttribute('aria-haspopup')).toBe('true');
// 		expect(trigger.getAttribute('aria-describedby')).toBeNull();
// 		expect(trigger.getAttribute('aria-expanded')).toBe('false');
// 	});
//
// 	it('should update ARIA attributes when popover opens and closes', fakeAsync(() => {
// 		component.popoverDirective.show();
// 		tick();
// 		fixture.detectChanges();
//
// 		const trigger = getTriggerElement();
// 		expect(trigger.getAttribute('aria-describedby')).toMatch(/go-cdk-popover-\w+/);
// 		expect(trigger.getAttribute('aria-expanded')).toBe('true');
//
// 		component.popoverDirective.hide();
// 		tick();
// 		fixture.detectChanges();
// 		flush();
//
// 		expect(trigger.getAttribute('aria-describedby')).toBeNull();
// 		expect(trigger.getAttribute('aria-expanded')).toBe('false');
// 	}));
//
// 	it('should trap focus when required', fakeAsync(() => {
// 		component.forceFocusTrap = true;
// 		component.trigger = 'click';
// 		fixture.detectChanges();
// 		getTriggerElement().click();
// 		tick();
// 		expect(component.popoverDirective.shouldTrapFocus).toBeTrue();
// 		cleanup();
// 	}));
//
// 	it('should handle tab navigation for interactive content', fakeAsync(() => {
// 		component.trigger = 'click';
// 		component.showCloseButton = false;
// 		component.showExtraTriggers = true;
// 		fixture.detectChanges();
//
// 		const trigger = getTriggerElement('template-trigger');
// 		trigger.click();
// 		tick();
// 		fixture.detectChanges();
//
// 		const popoverContent = getPopoverContentElement();
// 		const interactiveButton = popoverContent.querySelector('.interactive-button') as HTMLElement;
//
// 		interactiveButton.focus();
// 		const tabEvent = new KeyboardEvent('keydown', {
// 			key: 'Tab',
// 			shiftKey: false,
// 			bubbles: true,
// 			cancelable: true
// 		});
// 		const overlayElement = popoverContent!.closest('.cdk-overlay-pane') as HTMLElement;
// 		overlayElement.dispatchEvent(tabEvent);
// 		tick();
// 		fixture.detectChanges();
// 		flush();
// 		expectPopoverState(false);
// 	}));
//
// 	it('should close popover when shift-tabbing before first element', fakeAsync(() => {
// 		component.trigger = 'click';
// 		component.showCloseButton = false;
// 		component.showExtraTriggers = true;
// 		fixture.detectChanges();
//
// 		const trigger = getTriggerElement('template-trigger');
// 		trigger.click();
// 		tick();
// 		fixture.detectChanges();
//
// 		const popoverContent = getPopoverContentElement();
// 		expect(popoverContent).toBeTruthy();
//
// 		const overlayElement = popoverContent.closest('.cdk-overlay-pane') as HTMLElement;
// 		const firstTabbableElement = overlayElement.querySelector(TABBABLE_SELECTOR) as HTMLElement;
// 		firstTabbableElement.focus();
// 		tick();
// 		expect(document.activeElement).toBe(firstTabbableElement);
//
// 		const shiftTabEvent = new KeyboardEvent('keydown', {
// 			key: 'Tab',
// 			code: 'Tab',
// 			shiftKey: true,
// 			bubbles: true
// 		});
// 		spyOn(shiftTabEvent, 'preventDefault').and.callThrough();
// 		overlayElement.dispatchEvent(shiftTabEvent);
//
// 		tick();
// 		fixture.detectChanges();
// 		flush();
//
// 		expect(shiftTabEvent.preventDefault).toHaveBeenCalled();
// 		expect(getPopoverContentElement()).toBeFalsy();
// 		const simpleTrigger = getTriggerElement('simple-trigger');
// 		expect(document.activeElement).toBe(simpleTrigger);
// 	}));
//
// 	it('should update content and handle component lifecycle', fakeAsync(() => {
// 		component.showExtraTriggers = true;
// 		fixture.detectChanges();
//
// 		const trigger = getTriggerElement('component-trigger');
//
// 		trigger.dispatchEvent(new Event('mouseenter'));
// 		tick();
// 		fixture.detectChanges();
// 		expect(getPopoverContentElement()).toBeTruthy();
// 		cleanup();
// 	}));
//
// 	it('should add/remove popover-high-z class on the cdk-overlay-container when opening/closing', fakeAsync(() => {
// 		const oc = overlayContainerElement.closest('.cdk-overlay-container') as HTMLElement;
// 		expect(oc).toBeTruthy();
// 		expect(oc.classList.contains('popover-high-z')).toBeFalse();
//
// 		component.popoverDirective.show();
// 		tick();
// 		fixture.detectChanges();
//
// 		expect(oc.classList.contains('popover-high-z')).toBeTrue();
//
// 		component.popoverDirective.hide();
// 		tick();
// 		flush();
// 		fixture.detectChanges();
//
// 		expect(oc.classList.contains('popover-high-z')).toBeFalse();
// 	}));
//
// 	it('should apply box-shadow when goCdkPopoverShadow is true', fakeAsync(() => {
// 		component.shadow = true;
// 		component.trigger = 'click';
// 		fixture.detectChanges();
//
// 		getTriggerElement().click();
// 		tick();
// 		fixture.detectChanges();
//
// 		const panel = getPopoverContentElement() as HTMLElement;
// 		expect(panel).toBeTruthy();
//
// 		const boxShadow = panel.style.boxShadow;
// 		expect(boxShadow).toContain('rgba(0, 0, 0, 0.2)');
// 		expect(boxShadow).toContain('rgba(0, 0, 0, 0.1)');
//
// 		cleanup();
// 	}));
//
// 	it('should NOT apply box-shadow when goCdkPopoverShadow is false', fakeAsync(() => {
// 		component.shadow = false;
// 		component.trigger = 'click';
// 		fixture.detectChanges();
//
// 		getTriggerElement().click();
// 		tick();
// 		fixture.detectChanges();
//
// 		const panel = getPopoverContentElement() as HTMLElement;
// 		expect(panel).toBeTruthy();
// 		expect(panel.style.boxShadow).toBe('');
//
// 		cleanup();
// 	}));
//
// 	describe('maxHeight → CSS variable + class toggle', () => {
// 		it('should set --go-cdk-popover-max-h with px when number is provided and add has-scroll-cap', fakeAsync(() => {
// 			component.maxHeight = 300; // number → px
// 			component.trigger = 'click';
// 			fixture.detectChanges();
//
// 			getTriggerElement().click();
// 			tick();
// 			fixture.detectChanges();
//
// 			const panel = getPopoverContentElement() as HTMLElement;
// 			expect(panel).toBeTruthy();
// 			expect(panel.style.getPropertyValue('--go-cdk-popover-max-h').trim()).toBe('300px');
// 			expect(panel.classList.contains('has-scroll-cap')).toBeTrue();
//
// 			cleanup();
// 		}));
//
// 		it('should set --go-cdk-popover-max-h when numeric string is provided (adding px)', fakeAsync(() => {
// 			component.maxHeight = '420'; // string number → px
// 			component.trigger = 'click';
// 			fixture.detectChanges();
//
// 			getTriggerElement().click();
// 			tick();
// 			fixture.detectChanges();
//
// 			const panel = getPopoverContentElement() as HTMLElement;
// 			expect(panel.style.getPropertyValue('--go-cdk-popover-max-h').trim()).toBe('420px');
// 			expect(panel.classList.contains('has-scroll-cap')).toBeTrue();
//
// 			cleanup();
// 		}));
//
// 		it('should set --go-cdk-popover-max-h as-is when unit string provided', fakeAsync(() => {
// 			component.maxHeight = '50%';
// 			component.trigger = 'click';
// 			fixture.detectChanges();
//
// 			getTriggerElement().click();
// 			tick();
// 			fixture.detectChanges();
//
// 			const panel = getPopoverContentElement() as HTMLElement;
// 			expect(panel.style.getPropertyValue('--go-cdk-popover-max-h').trim()).toBe('50%');
// 			expect(panel.classList.contains('has-scroll-cap')).toBeTrue();
//
// 			cleanup();
// 		}));
//
// 		it('should remove CSS var and class when maxHeight is null/empty', fakeAsync(() => {
// 			component.maxHeight = '';
// 			component.trigger = 'click';
// 			fixture.detectChanges();
//
// 			getTriggerElement().click();
// 			tick();
// 			fixture.detectChanges();
//
// 			let panel = getPopoverContentElement() as HTMLElement;
// 			expect(panel.style.getPropertyValue('--go-cdk-popover-max-h').trim()).toBe('');
// 			expect(panel.classList.contains('has-scroll-cap')).toBeFalse();
// 			cleanup();
//
// 			// also verify null
// 			component.maxHeight = null as any;
// 			fixture.detectChanges();
//
// 			getTriggerElement().click();
// 			tick();
// 			fixture.detectChanges();
//
// 			panel = getPopoverContentElement() as HTMLElement;
// 			expect(panel.style.getPropertyValue('--go-cdk-popover-max-h').trim()).toBe('');
// 			expect(panel.classList.contains('has-scroll-cap')).toBeFalse();
//
// 			cleanup();
// 		}));
//
// 		it('should update styles when inputs change between opens', fakeAsync(() => {
// 			// First open with one value
// 			component.maxHeight = 250;
// 			component.shadow = false;
// 			component.trigger = 'click';
// 			fixture.detectChanges();
//
// 			getTriggerElement().click();
// 			tick();
// 			fixture.detectChanges();
//
// 			let panel = getPopoverContentElement() as HTMLElement;
// 			expect(panel.style.getPropertyValue('--go-cdk-popover-max-h').trim()).toBe('250px');
// 			expect(panel.style.boxShadow).toBe('');
// 			expect(panel.classList.contains('has-scroll-cap')).toBeTrue();
//
// 			cleanup();
//
// 			// Change inputs and open again
// 			component.maxHeight = '60%';
// 			component.shadow = true;
// 			fixture.detectChanges();
//
// 			getTriggerElement().click();
// 			tick();
// 			fixture.detectChanges();
//
// 			panel = getPopoverContentElement() as HTMLElement;
// 			expect(panel.style.getPropertyValue('--go-cdk-popover-max-h').trim()).toBe('60%');
// 			expect(panel.classList.contains('has-scroll-cap')).toBeTrue();
// 			expect(panel.style.boxShadow).toContain('rgba(0, 0, 0, 0.2)');
//
// 			cleanup();
// 		}));
// 	});
//
// 	describe('Edge cases and error handling', () => {
// 		it('should handle all timeout clearing scenarios', fakeAsync(() => {
// 			component.trigger = 'hover';
// 			component.showDelay = 500;
// 			component.hideDelay = 300;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
//
// 			// Test clearing openTimeout on mouseleave
// 			trigger.dispatchEvent(new Event('mouseenter'));
// 			tick(250);
// 			trigger.dispatchEvent(new Event('mouseleave'));
// 			tick(500);
// 			expectPopoverState(false);
//
// 			// Test clearing closeTimeout on hide
// 			trigger.dispatchEvent(new Event('mouseenter'));
// 			tick();
// 			trigger.dispatchEvent(new Event('mouseleave'));
// 			tick(100);
// 			component.popoverDirective.hide();
// 			tick();
// 			flush();
// 			expectPopoverState(false);
//
// 			// Test touchTimeout clearing
// 			trigger.dispatchEvent(new Event('touchstart'));
// 			tick(100);
// 			fixture.destroy();
// 			expectPopoverState(false);
// 		}));
//
// 		it('should handle null reference scenarios gracefully', fakeAsync(() => {
// 			// Test with detached overlay
// 			component.popoverDirective.show();
// 			tick();
// 			component.popoverDirective.overlayRef?.detach();
// 			expect(component.popoverDirective.isOpen()).toBe(false);
// 			expect(component.popoverDirective.overlayRef).toBeTruthy();
//
// 			// Show again should reattach
// 			component.popoverDirective.show();
// 			tick();
// 			expectPopoverState(true);
// 			cleanup();
//
// 			// Test contentComponentRef null scenarios
// 			component.popoverDirective.show();
// 			tick();
// 			component.popoverDirective.contentComponentRef = undefined;
// 			component.popoverDirective.show(); // Should not crash
// 			tick();
// 			cleanup();
//
// 			// Test hoverable without content element
// 			component.trigger = 'hover';
// 			fixture.detectChanges();
// 			const trigger = getTriggerElement();
// 			trigger.dispatchEvent(new Event('mouseenter'));
// 			tick();
//
// 			if (component.popoverDirective.contentComponentRef) {
// 				Object.defineProperty(component.popoverDirective.contentComponentRef, 'location', {
// 					get: () => ({ nativeElement: undefined })
// 				});
// 			}
//
// 			trigger.dispatchEvent(new Event('mouseleave'));
// 			tick(150);
// 			expect(true).toBe(true); // Should not crash
// 			cleanup();
// 		}));
//
// 		it('should not create multiple overlays', fakeAsync(() => {
// 			component.popoverDirective.show();
// 			tick();
// 			const firstPanel = getPopoverContentElement();
//
// 			component.popoverDirective.show();
// 			tick();
//
// 			const panels = overlayContainerElement.querySelectorAll('.go-cdk-popover-panel');
// 			expect(panels.length).toBe(1);
// 			expect(panels[0]).toBe(firstPanel);
// 			cleanup();
// 		}));
//
// 		it('should handle invalid position fallback', fakeAsync(() => {
// 			component.position = 'invalid' as any;
// 			fixture.detectChanges();
//
// 			component.popoverDirective.show();
// 			tick();
// 			expectPopoverState(true); // Should fallback to 'below'
// 			cleanup();
// 		}));
//
// 		it('should handle ESC key only for topmost overlay', fakeAsync(() => {
// 			component.trigger = 'click';
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
// 			trigger.click();
// 			tick();
// 			expectPopoverState(true);
//
// 			// Create higher z-index overlay
// 			const higherOverlay = document.createElement('div');
// 			higherOverlay.className = 'cdk-overlay-pane';
// 			higherOverlay.style.zIndex = '2000';
// 			const higherContent = document.createElement('button');
// 			higherOverlay.appendChild(higherContent);
// 			overlayContainerElement.appendChild(higherOverlay);
// 			higherContent.focus();
//
// 			// Set our overlay to lower z-index
// 			const ourOverlay = getPopoverContentElement()?.closest('.cdk-overlay-pane') as HTMLElement;
// 			if (ourOverlay) {
// 				ourOverlay.style.zIndex = '1000';
// 			}
//
// 			// ESC should not close our popover
// 			const escEvent = new KeyboardEvent('keydown', {
// 				key: 'Escape',
// 				bubbles: true,
// 				cancelable: true
// 			});
// 			overlayContainerElement.dispatchEvent(escEvent);
// 			tick();
// 			expectPopoverState(true);
//
// 			overlayContainerElement.removeChild(higherOverlay);
// 			cleanup();
// 		}));
//
// 		it('should return dark text color for light backgrounds', fakeAsync(() => {
// 			component.bgColor = '#ffffff';
// 			fixture.detectChanges();
//
// 			component.popoverDirective.show();
// 			tick();
// 			fixture.detectChanges();
//
// 			const panel = getPopoverContentElement();
// 			expect(panel).toBeTruthy();
//
// 			expect(panel.style.color).toBe('rgb(84, 84, 84)');
// 			expect(panel.style.getPropertyValue('--go-cdk-popover-bg-runtime')).toBe('#ffffff');
// 			cleanup();
// 		}));
//
// 		it('should return light text color for dark backgrounds', fakeAsync(() => {
// 			component.bgColor = '#000000';
// 			fixture.detectChanges();
//
// 			component.popoverDirective.show();
// 			tick();
// 			fixture.detectChanges();
//
// 			const panel = getPopoverContentElement();
// 			expect(panel).toBeTruthy();
//
// 			expect(panel.style.color).toBe('rgb(247, 247, 247)');
// 			expect(panel.style.getPropertyValue('--go-cdk-popover-bg-runtime')).toBe('#000000');
// 			cleanup();
// 		}));
//
// 		it('should use document.documentElement when popoverPanel is null', fakeAsync(() => {
// 			component.bgColor = 'var(--test-color)';
// 			fixture.detectChanges();
//
// 			component.popoverDirective.show();
// 			tick();
// 			fixture.detectChanges();
//
// 			const contentComponent = component.popoverDirective.contentComponentRef?.instance;
// 			expect(contentComponent).toBeTruthy();
//
// 			// The component should handle the case where popoverPanel is null
// 			// and fall back to document.documentElement
// 			expect(getPopoverContentElement()).toBeTruthy();
// 			cleanup();
// 		}));
//
// 		it('should handle CSS variable resolution returning empty string', fakeAsync(() => {
// 			// Use a CSS variable that doesn't exist
// 			component.bgColor = 'var(--nonexistent-color)';
// 			fixture.detectChanges();
//
// 			component.popoverDirective.show();
// 			tick();
// 			fixture.detectChanges();
//
// 			// Should fallback to default color when CSS var doesn't exist
// 			expect(getPopoverContentElement()).toBeTruthy();
// 			cleanup();
// 		}));
//
// 		it('should return early when trigger is not hover', fakeAsync(() => {
// 			component.trigger = 'click';
// 			fixture.detectChanges();
//
// 			// Show popover first to set up state
// 			component.popoverDirective.show();
// 			tick();
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
//
// 			// Trigger mouseleave - should not affect click-triggered popover
// 			trigger.dispatchEvent(new Event('mouseleave'));
// 			tick();
// 			fixture.detectChanges();
//
// 			// Popover should still be open since trigger is 'click', not 'hover'
// 			expect(getPopoverContentElement()).toBeTruthy();
//
// 			cleanup();
// 		}));
//
// 		it('should clear hoverCheckTimeout in clearAllTimeouts via ngOnDestroy', fakeAsync(() => {
// 			component.trigger = 'hover';
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
//
// 			// Open popover
// 			trigger.dispatchEvent(new Event('mouseenter'));
// 			tick();
// 			fixture.detectChanges();
// 			expect(getPopoverContentElement()).toBeTruthy();
//
// 			// Mouse leave to start hoverCheckTimeout
// 			trigger.dispatchEvent(new Event('mouseleave'));
// 			tick(50); // Partial hoverCheck delay
//
// 			// Destroy component - should clear hoverCheckTimeout
// 			fixture.destroy();
// 			tick(100); // Complete hoverCheck delay
//
// 			// Component destroyed, so no popover
// 			expect(getPopoverContentElement()).toBeFalsy();
// 		}));
//
// 		it('should handle getNextTabbableElement returning null when trigger is last tabbable element', fakeAsync(() => {
// 			component.trigger = 'click';
// 			component.showCloseButton = false;
// 			component.showExtraTriggers = true;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement('template-trigger');
//
// 			// Remove all other tabbable elements
// 			const allTabbable = document.querySelectorAll(TABBABLE_SELECTOR);
// 			const originalVisibility: Map<Element, string> = new Map();
//
// 			allTabbable.forEach((el) => {
// 				if (el !== trigger) {
// 					const htmlEl = el as HTMLElement;
// 					originalVisibility.set(el, htmlEl.style.visibility);
// 					htmlEl.style.visibility = 'hidden';
// 				}
// 			});
//
// 			trigger.click();
// 			tick();
// 			fixture.detectChanges();
//
// 			const popoverContent = getPopoverContentElement();
// 			const interactiveButton = popoverContent!.querySelector('.interactive-button') as HTMLElement;
// 			interactiveButton.focus();
//
// 			// Tab should try to move to next element, but there isn't one
// 			const overlayElement = popoverContent!.closest('.cdk-overlay-pane') as HTMLElement;
// 			overlayElement.focus();
//
// 			const tabEvent = new KeyboardEvent('keydown', {
// 				key: 'Tab',
// 				shiftKey: false,
// 				bubbles: true,
// 				cancelable: true
// 			});
//
// 			overlayElement.dispatchEvent(tabEvent);
// 			tick();
// 			fixture.detectChanges();
// 			expect(getPopoverContentElement()).toBeFalsy();
//
// 			originalVisibility.forEach((visibility, el) => {
// 				(el as HTMLElement).style.visibility = visibility;
// 			});
// 			cleanup();
// 		}));
//
// 		it('should handle getPreviousTabbableElement returning null when trigger is first tabbable element', fakeAsync(() => {
// 			component.trigger = 'click';
// 			component.showCloseButton = false;
// 			component.showExtraTriggers = true;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement('template-trigger');
//
// 			// Remove all other tabbable elements
// 			const allTabbable = document.querySelectorAll(TABBABLE_SELECTOR);
// 			const originalVisibility: Map<Element, string> = new Map();
//
// 			allTabbable.forEach((el) => {
// 				if (el !== trigger) {
// 					const htmlEl = el as HTMLElement;
// 					originalVisibility.set(el, htmlEl.style.visibility);
// 					htmlEl.style.visibility = 'hidden';
// 				}
// 			});
//
// 			trigger.click();
// 			tick();
// 			fixture.detectChanges();
//
// 			const popoverContent = getPopoverContentElement();
//
// 			const overlayElement = popoverContent!.closest('.cdk-overlay-pane') as HTMLElement;
// 			const firstTabbable = overlayElement.querySelector(TABBABLE_SELECTOR) as HTMLElement;
// 			firstTabbable.focus();
//
// 			// Shift+Tab should try to move to previous element, but there isn't one
// 			const shiftTabEvent = new KeyboardEvent('keydown', {
// 				key: 'Tab',
// 				shiftKey: true,
// 				bubbles: true,
// 				cancelable: true
// 			});
//
// 			overlayElement.dispatchEvent(shiftTabEvent);
// 			tick();
// 			fixture.detectChanges();
// 			flush();
// 			expect(getPopoverContentElement()).toBeFalsy();
//
// 			originalVisibility.forEach((visibility, el) => {
// 				(el as HTMLElement).style.visibility = visibility;
// 			});
// 			cleanup();
// 		}));
//
// 		it('should handle all arrow position changes during position updates', fakeAsync(() => {
// 			component.showArrow = true;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
// 			// Test arrow-above (popover positioned above trigger)
// 			component.position = 'above';
// 			fixture.detectChanges();
// 			component.popoverDirective.show();
// 			tick();
// 			fixture.detectChanges();
//
// 			let contentRef = component.popoverDirective.contentComponentRef;
// 			expect(contentRef).toBeTruthy();
// 			expect(contentRef!.instance.arrowPosition).toBe('arrow-above');
//
// 			component.popoverDirective.hide();
// 			tick();
// 			fixture.detectChanges();
// 			flush();
//
// 			// Test arrow-below (popover positioned below trigger)
// 			component.position = 'below';
// 			fixture.detectChanges();
// 			component.popoverDirective.show();
// 			tick();
// 			fixture.detectChanges();
//
// 			contentRef = component.popoverDirective.contentComponentRef;
// 			expect(contentRef!.instance.arrowPosition).toBe('arrow-below');
//
// 			component.popoverDirective.hide();
// 			tick();
// 			fixture.detectChanges();
// 			flush();
//
// 			// Test arrow-before (popover positioned to the left of trigger)
// 			component.position = 'before';
// 			tick();
// 			fixture.detectChanges();
// 			component.popoverDirective.show();
// 			tick();
// 			fixture.detectChanges();
//
// 			contentRef = component.popoverDirective.contentComponentRef;
// 			expect(contentRef!.instance.arrowPosition).toBe('arrow-before');
//
// 			component.popoverDirective.hide();
// 			tick();
// 			fixture.detectChanges();
// 			flush();
//
// 			// Test arrow-after (popover positioned to the right of trigger)
// 			component.position = 'after';
// 			fixture.detectChanges();
// 			component.popoverDirective.show();
// 			tick();
// 			fixture.detectChanges();
//
// 			contentRef = component.popoverDirective.contentComponentRef;
// 			expect(contentRef!.instance.arrowPosition).toBe('arrow-after');
//
// 			// Reset trigger position
// 			trigger.style.position = '';
// 			trigger.style.top = '';
// 			trigger.style.left = '';
// 			trigger.style.zIndex = '';
//
// 			cleanup();
// 		}));
//
// 		it('should clear openTimeout when mouseleave occurs during showDelay', fakeAsync(() => {
// 			component.trigger = 'hover';
// 			component.showDelay = 500;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
//
// 			trigger.dispatchEvent(new Event('mouseenter'));
// 			tick(250); // partial delay
//
// 			trigger.dispatchEvent(new Event('mouseleave'));
// 			tick(500);
// 			fixture.detectChanges();
//
// 			// Popover should NOT open because openTimeout was cleared
// 			expect(getPopoverContentElement()).toBeFalsy();
// 			flush();
// 		}));
//
// 		it('should clear openTimeout when hiding', fakeAsync(() => {
// 			component.showDelay = 500;
// 			fixture.detectChanges();
//
// 			// Start showing with delay
// 			component.popoverDirective.show();
// 			tick(250); // Partial delay
//
// 			// Hide before show completes
// 			component.popoverDirective.hide();
// 			tick(300); // Complete original delay
// 			fixture.detectChanges();
//
// 			// Should not open since hide was called
// 			expect(getPopoverContentElement()).toBeFalsy();
// 			flush();
// 		}));
//
// 		it('should clear closeTimeout when hiding', fakeAsync(() => {
// 			component.hideDelay = 300;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
//
// 			// Open popover
// 			trigger.dispatchEvent(new Event('mouseenter'));
// 			tick();
// 			fixture.detectChanges();
// 			expect(getPopoverContentElement()).toBeTruthy();
//
// 			// Start hiding with delay
// 			trigger.dispatchEvent(new Event('mouseleave'));
// 			tick(100); // Partial delay
//
// 			// Call hide again - should clear previous closeTimeout
// 			component.popoverDirective.hide();
// 			tick();
// 			fixture.detectChanges();
// 			flush();
//
// 			expect(getPopoverContentElement()).toBeFalsy();
// 		}));
//
// 		it('should clear openTimeout on destroy', fakeAsync(() => {
// 			component.showDelay = 500;
// 			component.hideDelay = 300;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
//
// 			trigger.dispatchEvent(new Event('touchstart'));
// 			component.popoverDirective.show();
// 			tick(100);
// 			fixture.destroy();
// 			tick(1000); // Complete all delays
//
// 			expect(getPopoverContentElement()).toBeFalsy();
// 		}));
//
// 		it('should hide with delay when popover is open and trigger is hover', fakeAsync(() => {
// 			component.trigger = 'hover';
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
//
// 			// Open popover via hover
// 			trigger.dispatchEvent(new Event('mouseenter'));
// 			tick();
// 			fixture.detectChanges();
// 			expect(getPopoverContentElement()).toBeTruthy();
//
// 			// Start touch then end it - should trigger cancelTouchTimeout
// 			trigger.dispatchEvent(new Event('touchstart'));
// 			tick(100);
// 			trigger.dispatchEvent(new Event('touchend'));
//
// 			// Should hide with 500ms delay for touch devices
// 			tick(500);
// 			fixture.detectChanges();
// 			flush();
//
// 			expect(getPopoverContentElement()).toBeFalsy();
// 		}));
//
// 		it('should handle tab when focused element is outside overlay', fakeAsync(() => {
// 			component.trigger = 'click';
// 			component.showCloseButton = false;
// 			component.showExtraTriggers = true;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement('template-trigger');
// 			trigger.click();
// 			tick();
// 			fixture.detectChanges();
//
// 			// Focus element outside overlay
// 			const outsideElement = document.createElement('button');
// 			document.body.appendChild(outsideElement);
// 			outsideElement.focus();
//
// 			// Tab should not affect popover when focus is outside
// 			const tabEvent = new KeyboardEvent('keydown', {
// 				key: 'Tab',
// 				bubbles: true,
// 				cancelable: true
// 			});
//
// 			const overlayElement = getPopoverContentElement()!.closest('.cdk-overlay-pane') as HTMLElement;
// 			overlayElement.dispatchEvent(tabEvent);
// 			tick();
// 			fixture.detectChanges();
//
// 			// Popover should remain open
// 			expect(getPopoverContentElement()).toBeTruthy();
//
// 			// Cleanup
// 			document.body.removeChild(outsideElement);
// 			cleanup();
// 		}));
//
// 		it('should use below position as fallback for invalid position', fakeAsync(() => {
// 			component.position = 'invalid' as any;
// 			fixture.detectChanges();
//
// 			component.popoverDirective.show();
// 			tick();
// 			fixture.detectChanges();
//
// 			expect(getPopoverContentElement()).toBeTruthy();
// 			cleanup();
// 		}));
//
// 		it('should clear closeTimeout in clearAllTimeouts via ngOnDestroy', fakeAsync(() => {
// 			component.trigger = 'hover';
// 			component.hideDelay = 300;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
//
// 			// Open popover
// 			trigger.dispatchEvent(new Event('mouseenter'));
// 			tick();
// 			fixture.detectChanges();
// 			expect(getPopoverContentElement()).toBeTruthy();
//
// 			// Start hiding with delay - this sets closeTimeout
// 			trigger.dispatchEvent(new Event('mouseleave'));
// 			tick(150); // Partial delay
//
// 			// Destroy component - should call clearAllTimeouts and clear closeTimeout
// 			fixture.destroy();
// 			tick(200); // Complete original delay
//
// 			// Popover should be gone due to destroy, not due to timeout
// 			expect(getPopoverContentElement()).toBeFalsy();
// 		}));
// 	});
//
// 	it('setupOverlayEvents should hide hover popover on document click outside trigger and overlay', fakeAsync(() => {
// 		component.trigger = 'hover';
// 		fixture.detectChanges();
//
// 		const trigger = getTriggerElement();
// 		trigger.dispatchEvent(new Event('mouseenter'));
// 		tick();
// 		expectPopoverState(true);
//
// 		// create and click an element outside both trigger and overlay
// 		const outsideElement = document.createElement('div');
// 		document.body.appendChild(outsideElement);
// 		const pointerEvent = new PointerEvent('pointerdown', {
// 			bubbles: true,
// 			cancelable: true,
// 			clientX: 0,
// 			clientY: 0
// 		});
// 		Object.defineProperty(pointerEvent, 'target', {
// 			value: outsideElement,
// 			writable: false
// 		});
// 		document.dispatchEvent(pointerEvent);
//
// 		tick();
// 		flush();
// 		expectPopoverState(false);
//
// 		document.body.removeChild(outsideElement);
// 	}));
//
// 	describe('onFocus and onBlur handlers', () => {
// 		it('should not show popover when disabled on focus', fakeAsync(() => {
// 			component.trigger = 'hover';
// 			component.disabled = true;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
// 			trigger.dispatchEvent(new Event('focus'));
// 			tick();
// 			fixture.detectChanges();
//
// 			expectPopoverState(false);
// 		}));
//
// 		it('should not show popover when suppressNextFocusOpen is true', fakeAsync(() => {
// 			component.trigger = 'hover';
// 			component.showExtraTriggers = true; // template content which contains interactive content (button)
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement('template-trigger');
//
// 			trigger.dispatchEvent(new Event('mouseenter'));
// 			tick();
// 			fixture.detectChanges();
// 			expectPopoverState(true);
//
// 			// focus the interactive button inside the popover
// 			const popoverContent = getPopoverContentElement();
// 			const interactiveButton = popoverContent?.querySelector('.interactive-button') as HTMLElement;
// 			expect(interactiveButton).toBeTruthy();
// 			interactiveButton.focus();
// 			tick();
//
// 			// focus is actually on the button inside the overlay
// 			expect(document.activeElement).toBe(interactiveButton);
// 			const overlayPane = popoverContent?.closest('.cdk-overlay-pane') as HTMLElement;
//
// 			// while focused inside overlay - this sets suppressNextFocusOpen
// 			const escEvent = new KeyboardEvent('keydown', {
// 				key: 'Escape',
// 				bubbles: true,
// 				cancelable: true
// 			});
// 			overlayPane.dispatchEvent(escEvent);
// 			tick();
// 			flush();
//
// 			expectPopoverState(false);
// 			expect(document.activeElement).toBe(trigger);
//
// 			// focus event should not open due to suppressNextFocusOpen
// 			trigger.dispatchEvent(new Event('focus'));
// 			tick();
// 			expectPopoverState(false);
//
// 			// blur should reset suppressNextFocusOpen
// 			trigger.dispatchEvent(new Event('blur'));
// 			tick();
//
// 			// focus should work again
// 			trigger.dispatchEvent(new Event('focus'));
// 			tick();
// 			expectPopoverState(true);
//
// 			cleanup();
// 		}));
// 	});
//
// 	describe('isInteractive method', () => {
// 		it('should return false when overlayRef has no attached content', fakeAsync(() => {
// 			component.trigger = 'click';
// 			component.showExtraTriggers = true;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement('template-trigger');
// 			// get the directive instance from the template trigger
// 			const templateTriggerDirective = fixture.debugElement
// 				.query(By.css('#template-trigger'))
// 				.injector.get(GoCdkPopoverDirective);
//
// 			expect(templateTriggerDirective.isInteractive()).toBe(false);
//
// 			// template content that has interactive button
// 			trigger.click();
// 			tick();
// 			fixture.detectChanges();
//
// 			// now it should be interactive because template has a button
// 			const popoverContent = getPopoverContentElement();
// 			const interactiveElements = popoverContent?.querySelectorAll('button');
// 			expect(interactiveElements?.length).toBeGreaterThan(0);
// 			expect(templateTriggerDirective.isInteractive()).toBe(true);
//
// 			templateTriggerDirective.overlayRef?.detach();
// 			expect(templateTriggerDirective.isInteractive()).toBe(false);
//
// 			cleanup();
// 		}));
//
// 		it('should identify non-interactive content (tooltip)', fakeAsync(() => {
// 			component.trigger = 'hover';
// 			component.simpleContent = 'This is just a tooltip with no buttons';
// 			component.showCloseButton = false;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
// 			trigger.dispatchEvent(new Event('mouseenter'));
// 			tick();
// 			fixture.detectChanges();
//
// 			expect(component.popoverDirective.isInteractive()).toBe(false);
//
// 			cleanup();
// 		}));
// 	});
//
// 	describe('handleTriggerKeyboardEvent', () => {
// 		it('should handle Escape key on trigger', fakeAsync(() => {
// 			component.trigger = 'click';
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement();
// 			trigger.click();
// 			tick();
// 			expectPopoverState(true);
//
// 			const escEvent = new KeyboardEvent('keydown', {
// 				key: 'Escape',
// 				bubbles: true,
// 				cancelable: true
// 			});
//
// 			spyOn(escEvent, 'preventDefault');
// 			spyOn(escEvent, 'stopPropagation');
//
// 			trigger.dispatchEvent(escEvent);
// 			tick();
// 			flush();
//
// 			expect(escEvent.preventDefault).toHaveBeenCalled();
// 			expect(escEvent.stopPropagation).toHaveBeenCalled();
// 			expectPopoverState(false);
// 		}));
//
// 		it('should handle Shift+Tab on trigger to close popover', fakeAsync(() => {
// 			component.trigger = 'click';
// 			component.showExtraTriggers = true;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement('template-trigger');
// 			trigger.click();
// 			tick();
// 			expectPopoverState(true);
//
// 			trigger.focus();
//
// 			const shiftTabEvent = new KeyboardEvent('keydown', {
// 				key: 'Tab',
// 				shiftKey: true,
// 				bubbles: true,
// 				cancelable: true
// 			});
//
// 			trigger.dispatchEvent(shiftTabEvent);
// 			tick();
// 			flush();
//
// 			expectPopoverState(false);
// 		}));
//
// 		it('should handle Tab on trigger with interactive content', fakeAsync(() => {
// 			component.trigger = 'click';
// 			component.showExtraTriggers = true;
// 			fixture.detectChanges();
//
// 			const trigger = getTriggerElement('template-trigger');
// 			trigger.click();
// 			tick();
// 			fixture.detectChanges();
// 			expectPopoverState(true);
//
// 			trigger.focus();
//
// 			const tabEvent = new KeyboardEvent('keydown', {
// 				key: 'Tab',
// 				shiftKey: false,
// 				bubbles: true,
// 				cancelable: true
// 			});
//
// 			spyOn(tabEvent, 'preventDefault');
//
// 			trigger.dispatchEvent(tabEvent);
// 			tick();
//
// 			expect(tabEvent.preventDefault).toHaveBeenCalled();
// 			const popoverContent = getPopoverContentElement();
// 			const interactiveButton = popoverContent?.querySelector('.interactive-button') as HTMLElement;
// 			expect(document.activeElement).toBe(interactiveButton);
//
// 			cleanup();
// 		}));
// 	});
// });
