import {
    ChangeDetectionStrategy,
    Component,
    ElementRef,
    Injectable,
    ViewEncapsulation,
    inject,
    input,
    output,
} from '@angular/core';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { Overlay, type OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { Subject, type Observable } from 'rxjs';
import { LibBtnDirective } from '../../components/base/lib-button/lib-btn.directive';

export interface LibSnackbarConfig {
    /**
     * Auto-dismiss after this many ms. Omit to stay until dismissed. The
     * countdown is held while the pointer is over the snackbar or focus is
     * inside it, and starts again in full when both leave (WCAG 2.2.1).
     */
    duration?: number;
    /** Extra class(es) on the overlay panel. */
    panelClass?: string | string[];
}

/** Handle to an open snackbar. */
export class LibSnackbarRef {
    private readonly _afterDismissed = new Subject<void>();
    private readonly _onAction = new Subject<void>();
    private dismissed = false;
    private duration = 0;
    private held = false;
    private timer: ReturnType<typeof setTimeout> | undefined;

    constructor(private readonly overlayRef: OverlayRef) {}

    dismiss(): void {
        if (this.dismissed) return;
        this.dismissed = true;
        this.clearTimer();
        this.overlayRef.dispose();
        this._afterDismissed.next();
        this._afterDismissed.complete();
        this._onAction.complete();
    }

    /** Called by the service when the action button is clicked. */
    triggerAction(): void {
        this._onAction.next();
        this.dismiss();
    }

    afterDismissed(): Observable<void> {
        return this._afterDismissed.asObservable();
    }
    onAction(): Observable<void> {
        return this._onAction.asObservable();
    }

    /** Called by the service: dismiss after `duration` ms of not being held. */
    startTimer(duration: number): void {
        this.duration = duration;
        this.arm();
    }

    /**
     * Called by the service while the pointer is over the snackbar or focus is
     * inside it (`true`), and when both have left (`false`). Holding stops the
     * countdown; releasing starts it again from the full duration, so someone
     * who moved to the action and away again still has time to come back.
     */
    hold(held: boolean): void {
        if (this.held === held) return;
        this.held = held;
        if (held) this.clearTimer();
        else this.arm();
    }

    private arm(): void {
        this.clearTimer();
        if (this.dismissed || this.held || this.duration <= 0) return;
        this.timer = setTimeout(() => this.dismiss(), this.duration);
    }

    private clearTimer(): void {
        if (this.timer === undefined) return;
        clearTimeout(this.timer);
        this.timer = undefined;
    }
}

/**
 * Visual snackbar surface — message + optional action. Themed with `--ui-*`.
 *
 * Not a live region itself: a region attached to the page already filled is
 * skipped by many screen readers, so {@link LibSnackbarService} announces the
 * message through CDK `LiveAnnouncer`'s long-lived region instead.
 */
@Component({
    selector: 'lib-snackbar',
    standalone: true,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [LibBtnDirective],
    template: `
        <span class="lib-snackbar__message">{{ message() }}</span>
        @if (action()) {
            <button libBtn appearance="text" class="lib-snackbar__action" (click)="actionClick.emit()">
                {{ action() }}
            </button>
        }
    `,
    styles: `
        lib-snackbar {
            display: flex;
            align-items: center;
            gap: 1rem;
            min-width: 280px;
            max-width: min(560px, 90vw);
            margin: 0.5rem;
            padding: 0.875rem 1rem;
            border-radius: 8px;
            background: var(--ui-inverse-surface, #313033);
            color: var(--ui-inverse-on-surface, #f4eff4);
            box-shadow:
                0 3px 5px -1px rgb(0 0 0 / 0.2),
                0 6px 10px 0 rgb(0 0 0 / 0.14);
            animation: lib-snackbar-in var(--ui-motion-duration-quick)
                var(--ui-motion-ease-enter);
        }
        .lib-snackbar__message {
            flex: 1 1 auto;
        }
        /*
         * The action sits on the inverse surface, so it takes the inverse
         * primary. Through the button's own role token, from a selector that
         * outranks the look-scoped html.look-* .lib-btn--text rule: a
         * plain color here lost to it, and the action painted the page's
         * primary on the inverse surface, 2.01:1 (audit LIB-20).
         */
        .lib-snackbar .lib-snackbar__action.lib-btn {
            flex: 0 0 auto;
            --lb-main: var(--ui-inverse-primary, var(--ui-primary-container));
        }
        @keyframes lib-snackbar-in {
            from {
                opacity: 0;
                transform: translateY(8px);
            }
        }
    `,
    host: {
        class: 'lib-snackbar',
        '(mouseenter)': 'setPointer(true)',
        '(mouseleave)': 'setPointer(false)',
        '(focusin)': 'setFocus(true)',
        '(focusout)': 'onFocusOut($event)',
    },
})
export class LibSnackbarComponent {
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private pointerInside = false;
    private focusInside = false;

    readonly message = input<string>('');
    readonly action = input<string | undefined>(undefined);
    readonly actionClick = output<void>();
    /** `true` while the pointer is over the snackbar or focus is inside it. */
    readonly holdChange = output<boolean>();

    protected setPointer(inside: boolean): void {
        this.pointerInside = inside;
        this.emitHold();
    }

    protected setFocus(inside: boolean): void {
        this.focusInside = inside;
        this.emitHold();
    }

    protected onFocusOut(event: FocusEvent): void {
        const next = event.relatedTarget;
        // Focus moving between elements inside the snackbar is not leaving it.
        if (next instanceof Node && this.host.nativeElement.contains(next)) return;
        this.setFocus(false);
    }

    private emitHold(): void {
        this.holdChange.emit(this.pointerInside || this.focusInside);
    }
}

/**
 * Toast notifications (CDK Overlay, bottom-center).
 * `open(message, action?, config?)` returns a {@link LibSnackbarRef}.
 *
 * One at a time: opening a snackbar dismisses the one already showing (its
 * `afterDismissed()` fires), so two never overlap. The message is announced
 * politely through CDK `LiveAnnouncer`.
 */
@Injectable({ providedIn: 'root' })
export class LibSnackbarService {
    private readonly overlay = inject(Overlay);
    private readonly announcer = inject(LiveAnnouncer);
    private current: LibSnackbarRef | undefined;

    open(message: string, action?: string, config?: LibSnackbarConfig): LibSnackbarRef {
        this.current?.dismiss();

        const overlayRef = this.overlay.create({
            positionStrategy: this.overlay
                .position()
                .global()
                .bottom('1rem')
                .centerHorizontally(),
            panelClass: config?.panelClass,
        });
        const ref = new LibSnackbarRef(overlayRef);
        this.current = ref;
        ref.afterDismissed().subscribe(() => {
            if (this.current === ref) this.current = undefined;
        });

        const cmp = overlayRef.attach(new ComponentPortal(LibSnackbarComponent));
        cmp.setInput('message', message);
        cmp.setInput('action', action);
        cmp.instance.actionClick.subscribe(() => ref.triggerAction());
        cmp.instance.holdChange.subscribe(held => ref.hold(held));

        void this.announcer.announce(message, 'polite');

        if (config?.duration && config.duration > 0) {
            ref.startTimer(config.duration);
        }
        return ref;
    }
}
