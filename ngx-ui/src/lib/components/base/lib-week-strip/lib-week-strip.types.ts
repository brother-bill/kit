export interface WeekDay {
    date: Date;
    dateKey: string;
    dayOfMonth: number;
    dayAbbrev: string;
    isToday: boolean;
    isSelected: boolean;
    hasEvents: boolean;
    isOutsideMonth: boolean;
}

export interface WeekStripDaySelectEvent {
    date: Date;
    dateKey: string;
}

export interface WeekStripWeekChangeEvent {
    direction: 'prev' | 'next';
    weekStartDate: Date;
}
