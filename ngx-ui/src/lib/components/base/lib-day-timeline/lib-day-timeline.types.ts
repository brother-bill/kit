export interface TimelineEvent {
    id: string;
    title: string;
    startMinutes: number;
    durationMinutes: number;
    color: string;
    description?: string;
}

export interface TimelineDragCreateEvent {
    startMinutes: number;
    endMinutes: number;
    date: Date;
}

export interface TimelineEventTapEvent {
    event: TimelineEvent;
}

export interface TimelineEventMoveEvent {
    event: TimelineEvent;
    newStartMinutes: number;
}

export interface TimelineEventResizeEvent {
    event: TimelineEvent;
    newDurationMinutes: number;
}

export interface TimelineDaySwipeEvent {
    direction: 'prev' | 'next';
}
