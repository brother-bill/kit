import {
    ChangeDetectionStrategy,
    Component,
    Injectable,
    ViewEncapsulation,
    inject,
    input,
    output,
} from '@angular/core';
import { Overlay, type OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { Subject, type Observable } from 'rxjs';
import { LibBtnDirective } from '../../components/base/lib-button/lib-btn.directive';

export interface LibSnackbarConfig {
    /** Auto-dismiss after this many ms. Omit to stay until dismissed. */
    duration?: number;
    /** Extra class(es) on the overlay panel. */
    panelClass?: string | string[];
}

/** Handle to an open snackbar. Mirrors the bits of `MatSnackBarRef` in use. */
export class LibSnackbarRef {
    private readonly _afterDismissed = new Subject<void>();
    private readonly _onAction = new Subject<void>();
    private dismissed = false;

    constructor(private readonly overlayRef: OverlayRef) {}

    dismiss(): void {
        if (this.dismissed) return;
        this.dismissed = true;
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
}

/** Visual snackbar surface — message + optional action. Themed with `--ui-*`. */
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
            animation: lib-snackbar-in 0.15s ease-out;
        }
        .lib-snackbar__message {
            flex: 1 1 auto;
        }
        .lib-snackbar__action.lib-btn {
            flex: 0 0 auto;
            color: var(--ui-inverse-primary, var(--ui-primary-container));
        }
        @keyframes lib-snackbar-in {
            from {
                opacity: 0;
                transform: translateY(8px);
            }
        }
        @media (prefers-reduced-motion: reduce) {
            lib-snackbar {
                animation: none;
            }
        }
    `,
    host: { class: 'lib-snackbar', role: 'status', 'aria-live': 'polite' },
})
export class LibSnackbarComponent {
    readonly message = input<string>('');
    readonly action = input<string | undefined>(undefined);
    readonly actionClick = output<void>();
}

/**
 * Toast notifications on CDK Overlay (bottom-centre) — no Angular Material.
 * Replaces `MatSnackBar`. `open(message, action?, config?)` mirrors the
 * Material signature and returns a {@link LibSnackbarRef}.
 */
@Injectable({ providedIn: 'root' })
export class LibSnackbarService {
    private readonly overlay = inject(Overlay);

    open(message: string, action?: string, config?: LibSnackbarConfig): LibSnackbarRef {
        const overlayRef = this.overlay.create({
            positionStrategy: this.overlay
                .position()
                .global()
                .bottom('1rem')
                .centerHorizontally(),
            panelClass: config?.panelClass,
        });
        const ref = new LibSnackbarRef(overlayRef);

        const cmp = overlayRef.attach(new ComponentPortal(LibSnackbarComponent));
        cmp.setInput('message', message);
        cmp.setInput('action', action);
        cmp.instance.actionClick.subscribe(() => ref.triggerAction());

        if (config?.duration && config.duration > 0) {
            setTimeout(() => ref.dismiss(), config.duration);
        }
        return ref;
    }
}
