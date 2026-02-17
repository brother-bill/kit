import {
    Component,
    ChangeDetectionStrategy,
    ViewEncapsulation,
    computed,
    input,
    output,
    signal,
    inject,
    ElementRef,
    OnInit,
    OnDestroy,
    NgZone,
    AfterViewInit,
} from '@angular/core';
import { DateService } from '../../../services/date/date.service';
import type {
    TimelineEvent,
    TimelineDragCreateEvent,
    TimelineEventTapEvent,
    TimelineEventMoveEvent,
    TimelineEventResizeEvent,
    TimelineDaySwipeEvent,
} from './lib-day-timeline.types';

const HOUR_LABELS = Array.from({ length: 24 }, (_, i) => {
    const h = i % 12 || 12;
    const ampm = i < 12 ? 'AM' : 'PM';
    return `${h} ${ampm}`;
});

const LEFT_GUTTER = 52;
const DRAG_HOLD_MS = 200;
const MIN_DRAG_DURATION_MIN = 60;
const SWIPE_THRESHOLD = 80;
const SWIPE_RATIO = 2;
const MOVE_HOLD_MS = 300;

@Component({
    selector: 'lib-day-timeline',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    template: `
        <div
            class="day-timeline"
            [style.height.px]="totalHeight()">
            <!-- Hour rows -->
            @for (label of hourLabels; track $index) {
                <div
                    class="day-timeline__hour-row"
                    [style.top.px]="$index * hourHeight()"
                    [style.height.px]="hourHeight()">
                    <span class="day-timeline__hour-label">{{ label }}</span>
                    <div class="day-timeline__hour-line"></div>
                </div>
            }

            <!-- Current time indicator -->
            @if (isToday()) {
                <div
                    class="day-timeline__now-line"
                    [style.top.px]="currentTimeTop()">
                    <div class="day-timeline__now-dot"></div>
                    <div class="day-timeline__now-rule"></div>
                </div>
            }

            <!-- Events -->
            @for (ev of events(); track ev.id) {
                <div
                    class="day-timeline__event"
                    [style.top.px]="getEventTop(ev)"
                    [style.height.px]="getEventHeight(ev)"
                    [style.left.px]="LEFT_GUTTER + 4"
                    [style.right.px]="8"
                    [style.background]="ev.color || 'var(--mat-sys-primary-container)'"
                    [attr.data-event-id]="ev.id"
                    (click)="onEventTap($event, ev)">
                    <span class="day-timeline__event-title">{{ ev.title }}</span>
                    <div
                        class="day-timeline__event-resize-handle"
                        [attr.data-resize-id]="ev.id">
                    </div>
                </div>
            }

            <!-- Drag preview -->
            @if (dragPreview()) {
                <div
                    class="day-timeline__drag-preview"
                    [style.top.px]="dragPreview()!.top"
                    [style.height.px]="dragPreview()!.height"
                    [style.left.px]="LEFT_GUTTER + 4"
                    [style.right.px]="8">
                    <span class="day-timeline__drag-preview-label">
                        {{ dragPreview()!.label }}
                    </span>
                </div>
            }
        </div>
    `,
    styles: `
        lib-day-timeline {
            display: block;
            overflow-y: auto;
            overflow-x: hidden;
            flex: 1;
            position: relative;
            -webkit-overflow-scrolling: touch;
            touch-action: pan-y;
        }

        .day-timeline {
            position: relative;
            min-width: 100%;
        }

        .day-timeline__hour-row {
            position: absolute;
            left: 0;
            right: 0;
            display: flex;
            align-items: flex-start;
        }

        .day-timeline__hour-label {
            width: ${LEFT_GUTTER}px;
            padding-right: 8px;
            text-align: right;
            font-size: 11px;
            color: var(--mat-sys-on-surface-variant);
            line-height: 1;
            transform: translateY(-6px);
            flex-shrink: 0;
        }

        .day-timeline__hour-line {
            flex: 1;
            height: 1px;
            background: var(--mat-sys-outline-variant, rgba(0, 0, 0, 0.12));
        }

        .day-timeline__now-line {
            position: absolute;
            left: ${LEFT_GUTTER - 6}px;
            right: 0;
            height: 2px;
            z-index: 3;
            display: flex;
            align-items: center;
            pointer-events: none;
        }

        .day-timeline__now-dot {
            width: 10px;
            height: 10px;
            border-radius: 50%;
            background: #ff3b30;
            flex-shrink: 0;
        }

        .day-timeline__now-rule {
            flex: 1;
            height: 2px;
            background: #ff3b30;
        }

        .day-timeline__event {
            position: absolute;
            border-radius: 6px;
            padding: 4px 8px;
            overflow: hidden;
            cursor: pointer;
            z-index: 2;
            min-height: 20px;
            box-sizing: border-box;
            -webkit-tap-highlight-color: transparent;
        }

        .day-timeline__event-title {
            font-size: 12px;
            font-weight: 500;
            color: var(--mat-sys-on-primary-container);
            line-height: 1.3;
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
            overflow: hidden;
        }

        .day-timeline__event-resize-handle {
            position: absolute;
            bottom: 0;
            left: 0;
            right: 0;
            height: 10px;
            cursor: ns-resize;
        }

        .day-timeline__drag-preview {
            position: absolute;
            border-radius: 6px;
            background: var(--mat-sys-primary);
            opacity: 0.4;
            z-index: 1;
            display: flex;
            align-items: flex-start;
            padding: 4px 8px;
        }

        .day-timeline__drag-preview-label {
            font-size: 11px;
            color: var(--mat-sys-on-primary);
            font-weight: 500;
        }
    `,
})
export class LibDayTimelineComponent implements OnInit, OnDestroy, AfterViewInit {
    private readonly dateService = inject(DateService);
    private readonly elementRef = inject(ElementRef<HTMLElement>);
    private readonly ngZone = inject(NgZone);

    /** The date this timeline represents */
    readonly date = input.required<Date>();

    /** Events to display */
    readonly events = input<TimelineEvent[]>([]);

    /** Height of each hour slot in pixels */
    readonly hourHeight = input<number>(60);

    /** Snap interval in minutes for drag operations */
    readonly snapIntervalMinutes = input<number>(15);

    /** Whether to auto-scroll to current time on load */
    readonly autoScrollToNow = input<boolean>(true);

    // Outputs
    readonly dragCreate = output<TimelineDragCreateEvent>();
    readonly eventTap = output<TimelineEventTapEvent>();
    readonly eventMove = output<TimelineEventMoveEvent>();
    readonly eventResize = output<TimelineEventResizeEvent>();
    readonly daySwipe = output<TimelineDaySwipeEvent>();

    protected readonly LEFT_GUTTER = LEFT_GUTTER;
    protected readonly hourLabels = HOUR_LABELS;

    readonly totalHeight = computed(() => 24 * this.hourHeight());

    readonly isToday = computed(() => {
        const dateKey = this.dateService.formatDateKey(this.date());
        return this.dateService.isToday(dateKey);
    });

    readonly currentTimeTop = signal(0);
    readonly dragPreview = signal<{ top: number; height: number; label: string } | null>(null);

    private currentTimeInterval: ReturnType<typeof setInterval> | null = null;

    // Drag-to-create state
    private isDragCreating = false;
    private dragHoldTimer: ReturnType<typeof setTimeout> | null = null;
    private dragStartY = 0;
    private dragStartMinutes = 0;
    private dragPointerId: number | null = null;

    // Event move state
    private isMovingEvent = false;
    private moveHoldTimer: ReturnType<typeof setTimeout> | null = null;
    private moveEvent: TimelineEvent | null = null;
    private movePointerId: number | null = null;
    private moveOffsetMinutes = 0;

    // Event resize state
    private isResizing = false;
    private resizeEvent: TimelineEvent | null = null;
    private resizePointerId: number | null = null;

    // Swipe state
    private swipeStartX = 0;
    private swipeStartY = 0;
    private swipePointerId: number | null = null;

    ngOnInit(): void {
        this.updateCurrentTime();
        this.ngZone.runOutsideAngular(() => {
            this.currentTimeInterval = setInterval(() => this.updateCurrentTime(), 60_000);
        });
    }

    ngAfterViewInit(): void {
        if (this.autoScrollToNow() && this.isToday()) {
            this.scrollToCurrentTime();
        }
        this.setupGestures();
    }

    ngOnDestroy(): void {
        if (this.currentTimeInterval) clearInterval(this.currentTimeInterval);
        if (this.dragHoldTimer) clearTimeout(this.dragHoldTimer);
        if (this.moveHoldTimer) clearTimeout(this.moveHoldTimer);
    }

    getEventTop(ev: TimelineEvent): number {
        return (ev.startMinutes / 60) * this.hourHeight();
    }

    getEventHeight(ev: TimelineEvent): number {
        return Math.max((ev.durationMinutes / 60) * this.hourHeight(), 20);
    }

    onEventTap(e: MouseEvent, ev: TimelineEvent): void {
        e.stopPropagation();
        if (this.isDragCreating || this.isMovingEvent || this.isResizing) return;
        this.eventTap.emit({ event: ev });
    }

    private updateCurrentTime(): void {
        const now = new Date();
        const minutes = now.getHours() * 60 + now.getMinutes();
        this.currentTimeTop.set((minutes / 60) * this.hourHeight());
    }

    private scrollToCurrentTime(): void {
        const el = this.elementRef.nativeElement;
        const now = new Date();
        const minutes = now.getHours() * 60 + now.getMinutes();
        const targetScroll = (minutes / 60) * this.hourHeight() - el.clientHeight / 3;
        el.scrollTop = Math.max(0, targetScroll);
    }

    private snapMinutes(minutes: number): number {
        const snap = this.snapIntervalMinutes();
        return Math.round(minutes / snap) * snap;
    }

    private yToMinutes(clientY: number): number {
        const el = this.elementRef.nativeElement;
        const rect = el.getBoundingClientRect();
        const scrollY = el.scrollTop;
        const y = clientY - rect.top + scrollY;
        return Math.max(0, Math.min(1440, (y / this.hourHeight()) * 60));
    }

    private minutesToTimeLabel(minutes: number): string {
        const h = Math.floor(minutes / 60) % 12 || 12;
        const m = Math.floor(minutes % 60);
        const ampm = minutes < 720 ? 'AM' : 'PM';
        return m === 0 ? `${h} ${ampm}` : `${h}:${String(m).padStart(2, '0')} ${ampm}`;
    }

    private setupGestures(): void {
        const el = this.elementRef.nativeElement;

        this.ngZone.runOutsideAngular(() => {
            el.addEventListener('pointerdown', (e: PointerEvent) => {
                const target = e.target as HTMLElement;

                // Check if tapping on a resize handle
                const resizeId = target.getAttribute('data-resize-id');
                if (resizeId) {
                    this.startResize(e, resizeId);
                    return;
                }

                // Check if tapping on an event (for move)
                const eventEl = target.closest('[data-event-id]') as HTMLElement | null;
                if (eventEl) {
                    this.startMoveHold(e, eventEl.getAttribute('data-event-id')!);
                    return;
                }

                // Record swipe start
                this.swipeStartX = e.clientX;
                this.swipeStartY = e.clientY;
                this.swipePointerId = e.pointerId;

                // Start drag-to-create hold timer
                this.startDragHold(e);
            }, { passive: true });

            el.addEventListener('pointermove', (e: PointerEvent) => {
                if (this.isDragCreating && this.dragPointerId === e.pointerId) {
                    this.updateDragCreate(e);
                } else if (this.isMovingEvent && this.movePointerId === e.pointerId) {
                    this.updateMove(e);
                } else if (this.isResizing && this.resizePointerId === e.pointerId) {
                    this.updateResize(e);
                }
            }, { passive: true });

            el.addEventListener('pointerup', (e: PointerEvent) => {
                if (this.isDragCreating && this.dragPointerId === e.pointerId) {
                    this.finishDragCreate(e);
                } else if (this.isMovingEvent && this.movePointerId === e.pointerId) {
                    this.finishMove(e);
                } else if (this.isResizing && this.resizePointerId === e.pointerId) {
                    this.finishResize(e);
                } else if (this.swipePointerId === e.pointerId) {
                    this.checkSwipe(e);
                }

                this.clearHoldTimers();
            }, { passive: true });

            el.addEventListener('pointercancel', (e: PointerEvent) => {
                if (el.hasPointerCapture(e.pointerId)) {
                    el.releasePointerCapture(e.pointerId);
                }
                this.resetAllState();
            }, { passive: true });
        });
    }

    // ── Drag-to-create ──

    private startDragHold(e: PointerEvent): void {
        const startY = e.clientY;
        const pointerId = e.pointerId;

        this.dragHoldTimer = setTimeout(() => {
            this.ngZone.run(() => {
                this.isDragCreating = true;
                this.dragPointerId = pointerId;
                this.dragStartY = startY;
                this.dragStartMinutes = this.snapMinutes(this.yToMinutes(startY));

                try {
                    this.elementRef.nativeElement.setPointerCapture(pointerId);
                } catch { /* pointer may have been released */ }

                this.updateDragPreview(this.dragStartMinutes, this.dragStartMinutes + MIN_DRAG_DURATION_MIN);
            });
        }, DRAG_HOLD_MS);
    }

    private updateDragCreate(e: PointerEvent): void {
        const currentMinutes = this.snapMinutes(this.yToMinutes(e.clientY));
        const start = Math.min(this.dragStartMinutes, currentMinutes);
        const end = Math.max(this.dragStartMinutes, currentMinutes);
        const finalEnd = Math.max(end, start + MIN_DRAG_DURATION_MIN);
        this.updateDragPreview(start, Math.min(finalEnd, 1440));
    }

    private finishDragCreate(e: PointerEvent): void {
        try {
            this.elementRef.nativeElement.releasePointerCapture(e.pointerId);
        } catch { /* already released */ }

        const preview = this.dragPreview();
        if (preview) {
            const startMinutes = (preview.top / this.hourHeight()) * 60;
            const endMinutes = startMinutes + (preview.height / this.hourHeight()) * 60;
            this.ngZone.run(() => {
                this.dragCreate.emit({
                    startMinutes: Math.round(startMinutes),
                    endMinutes: Math.round(endMinutes),
                    date: this.date(),
                });
            });
        }

        this.isDragCreating = false;
        this.dragPointerId = null;
        this.dragPreview.set(null);
    }

    private updateDragPreview(startMin: number, endMin: number): void {
        const top = (startMin / 60) * this.hourHeight();
        const height = ((endMin - startMin) / 60) * this.hourHeight();
        const label = `${this.minutesToTimeLabel(startMin)} – ${this.minutesToTimeLabel(endMin)}`;
        this.dragPreview.set({ top, height, label });
    }

    // ── Event move ──

    private startMoveHold(e: PointerEvent, eventId: string): void {
        const pointerId = e.pointerId;
        const clientY = e.clientY;

        this.moveHoldTimer = setTimeout(() => {
            const ev = this.events().find(ev => ev.id === eventId);
            if (!ev) return;

            this.ngZone.run(() => {
                this.isMovingEvent = true;
                this.movePointerId = pointerId;
                this.moveEvent = ev;
                const tapMinutes = this.yToMinutes(clientY);
                this.moveOffsetMinutes = tapMinutes - ev.startMinutes;

                try {
                    this.elementRef.nativeElement.setPointerCapture(pointerId);
                } catch { /* pointer may have been released */ }
            });
        }, MOVE_HOLD_MS);
    }

    private updateMove(e: PointerEvent): void {
        if (!this.moveEvent) return;
        const tapMinutes = this.yToMinutes(e.clientY);
        const newStart = this.snapMinutes(tapMinutes - this.moveOffsetMinutes);
        const clampedStart = Math.max(0, Math.min(newStart, 1440 - this.moveEvent.durationMinutes));

        const top = (clampedStart / 60) * this.hourHeight();
        const height = (this.moveEvent.durationMinutes / 60) * this.hourHeight();
        const label = `${this.minutesToTimeLabel(clampedStart)} – ${this.minutesToTimeLabel(clampedStart + this.moveEvent.durationMinutes)}`;
        this.dragPreview.set({ top, height, label });
    }

    private finishMove(e: PointerEvent): void {
        try {
            this.elementRef.nativeElement.releasePointerCapture(e.pointerId);
        } catch { /* already released */ }

        if (this.moveEvent) {
            const tapMinutes = this.yToMinutes(e.clientY);
            const newStart = this.snapMinutes(tapMinutes - this.moveOffsetMinutes);
            const clampedStart = Math.max(0, Math.min(newStart, 1440 - this.moveEvent.durationMinutes));
            this.ngZone.run(() => {
                this.eventMove.emit({ event: this.moveEvent!, newStartMinutes: clampedStart });
            });
        }

        this.isMovingEvent = false;
        this.movePointerId = null;
        this.moveEvent = null;
        this.dragPreview.set(null);
    }

    // ── Event resize ──

    private startResize(e: PointerEvent, eventId: string): void {
        const ev = this.events().find(ev => ev.id === eventId);
        if (!ev) return;

        this.isResizing = true;
        this.resizeEvent = ev;
        this.resizePointerId = e.pointerId;

        try {
            this.elementRef.nativeElement.setPointerCapture(e.pointerId);
        } catch { /* pointer may have been released */ }
    }

    private updateResize(e: PointerEvent): void {
        if (!this.resizeEvent) return;
        const currentMinutes = this.snapMinutes(this.yToMinutes(e.clientY));
        const newDuration = Math.max(
            this.snapIntervalMinutes(),
            currentMinutes - this.resizeEvent.startMinutes,
        );

        const top = (this.resizeEvent.startMinutes / 60) * this.hourHeight();
        const height = (newDuration / 60) * this.hourHeight();
        const endMin = this.resizeEvent.startMinutes + newDuration;
        const label = `${this.minutesToTimeLabel(this.resizeEvent.startMinutes)} – ${this.minutesToTimeLabel(endMin)}`;
        this.dragPreview.set({ top, height, label });
    }

    private finishResize(e: PointerEvent): void {
        try {
            this.elementRef.nativeElement.releasePointerCapture(e.pointerId);
        } catch { /* already released */ }

        if (this.resizeEvent) {
            const currentMinutes = this.snapMinutes(this.yToMinutes(e.clientY));
            const newDuration = Math.max(
                this.snapIntervalMinutes(),
                currentMinutes - this.resizeEvent.startMinutes,
            );
            this.ngZone.run(() => {
                this.eventResize.emit({ event: this.resizeEvent!, newDurationMinutes: newDuration });
            });
        }

        this.isResizing = false;
        this.resizePointerId = null;
        this.resizeEvent = null;
        this.dragPreview.set(null);
    }

    // ── Swipe ──

    private checkSwipe(e: PointerEvent): void {
        if (this.isDragCreating || this.isMovingEvent || this.isResizing) return;

        const dx = e.clientX - this.swipeStartX;
        const dy = e.clientY - this.swipeStartY;
        const absDx = Math.abs(dx);
        const absDy = Math.abs(dy);

        if (absDx >= SWIPE_THRESHOLD && absDx > absDy * SWIPE_RATIO) {
            const direction: 'prev' | 'next' = dx < 0 ? 'next' : 'prev';
            this.ngZone.run(() => {
                this.daySwipe.emit({ direction });
            });
        }

        this.swipePointerId = null;
    }

    // ── Cleanup ──

    private clearHoldTimers(): void {
        if (this.dragHoldTimer) {
            clearTimeout(this.dragHoldTimer);
            this.dragHoldTimer = null;
        }
        if (this.moveHoldTimer) {
            clearTimeout(this.moveHoldTimer);
            this.moveHoldTimer = null;
        }
    }

    private resetAllState(): void {
        this.clearHoldTimers();
        this.isDragCreating = false;
        this.dragPointerId = null;
        this.isMovingEvent = false;
        this.movePointerId = null;
        this.moveEvent = null;
        this.isResizing = false;
        this.resizePointerId = null;
        this.resizeEvent = null;
        this.swipePointerId = null;
        this.dragPreview.set(null);
    }
}
