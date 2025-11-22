import {
    ChangeDetectionStrategy,
    Directive,
    ViewEncapsulation,
} from '@angular/core';
import { MatTooltip } from '@angular/material/tooltip';

@Directive({
    selector: '[libTooltip]',
    standalone: true,
    hostDirectives: [
        {
            directive: MatTooltip,
            inputs: [
                'matTooltip: libTooltip',
                'matTooltipPosition: libTooltipPosition',
                'matTooltipPositionAtOrigin: libTooltipPositionAtOrigin',
                'matTooltipDisabled: libTooltipDisabled',
                'matTooltipShowDelay: libTooltipShowDelay',
                'matTooltipHideDelay: libTooltipHideDelay',
                'matTooltipClass: libTooltipClass',
                'matTooltipTouchGestures: libTooltipTouchGestures',
            ],
        },
    ],
})
export class LibToolTipDirective {}
