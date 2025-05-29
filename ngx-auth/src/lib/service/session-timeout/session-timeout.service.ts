// import { Injectable, OnDestroy, inject } from '@angular/core';
// import { Router } from '@angular/router';
// import {
//   Subject,
//   fromEvent,
//   merge,
//   timer,
//   interval,
//   EMPTY,
//   BehaviorSubject,
//   switchMap,
//   takeUntil,
//   debounceTime,
//   filter,
//   map,
//   distinctUntilChanged,
//   tap,
//   catchError,
//   share,
//   combineLatest,
// } from 'rxjs';
// import { AuthService } from '../auth/auth.service';
// import { DialogService } from '@ustib-web/utils';
// import { DialogRef } from '@angular/cdk/dialog';
// import { SessionTimeoutDialogComponent } from '../../components/session-timeout-dialog/session-timeout-dialog.component';
//
// type SessionTimeoutDialogResult =
//   | 'continued'
//   | 'logout'
//   | 'timeout'
//   | 'unauthenticated'
//   | 'error';
//
// @Injectable({
//   providedIn: 'root',
// })
// export class SessionTimeoutService implements OnDestroy {
//   private readonly dialogService = inject(DialogService);
//   private readonly authService = inject(AuthService);
//   private readonly router = inject(Router);
//
//   private readonly INACTIVITY_TIMEOUT = 5 * 60 * 1000; // 5 minutes
//   private readonly WARNING_TIMEOUT = 60 * 1000; // 1 minute warning
//   private readonly TOKEN_CHECK_INTERVAL = 5 * 60 * 1000; // 5 minutes
//
//   private readonly destroy$ = new Subject<void>();
//   private readonly isActive$ = new BehaviorSubject<boolean>(false);
//   private currentDialogRef: DialogRef<
//     SessionTimeoutDialogResult,
//     SessionTimeoutDialogComponent
//   > | null = null;
//
//   // Activity detection stream
//   private readonly userActivity$ = merge(
//     fromEvent(document, 'click'),
//     fromEvent(document, 'keypress'),
//     fromEvent(document, 'mousemove'),
//     fromEvent(document, 'scroll')
//   ).pipe(
//     debounceTime(300),
//     map(() => Date.now()),
//     share()
//   );
//
//   public readonly showingWarning$ = new BehaviorSubject<boolean>(false);
//   public readonly warningTimeRemaining$ = new Subject<number>();
//
//   private readonly activeSession$ = combineLatest([
//     this.isActive$,
//     this.authService.isSignedIn$,
//     this.showingWarning$,
//   ]).pipe(
//     map(([isActive, isAuthenticated, showingWarning]) => ({
//       isActive,
//       isAuthenticated,
//       showingWarning,
//     })),
//     filter(
//       (state) =>
//         state.isActive && state.isAuthenticated && !state.showingWarning
//     ),
//     distinctUntilChanged()
//   );
//
//   private readonly inactivityTimer$ = this.activeSession$.pipe(
//     switchMap(() => {
//       // Start with initial timer immediately when session becomes active
//       const resetTrigger$ = merge(
//         timer(0), // Emit immediately to start first timer
//         this.userActivity$ // Then emit on each activity
//       );
//
//       return resetTrigger$.pipe(
//         switchMap(() => timer(this.INACTIVITY_TIMEOUT)),
//         takeUntil(
//           merge(
//             this.isActive$.pipe(filter((active) => !active)),
//             this.showingWarning$.pipe(filter((warning) => warning))
//           )
//         )
//       );
//     })
//   );
//
//   private readonly tokenCheck$ = this.activeSession$.pipe(
//     switchMap(() =>
//       interval(this.TOKEN_CHECK_INTERVAL).pipe(
//         switchMap(() => this.performTokenCheck()),
//         takeUntil(this.isActive$.pipe(filter((active) => !active)))
//       )
//     )
//   );
//
//   constructor() {
//     this.setupReactiveStreams();
//   }
//
//   private setupReactiveStreams(): void {
//     // Handle inactivity timeouts
//     this.inactivityTimer$.pipe(takeUntil(this.destroy$)).subscribe(() => {
//       this.showWarning();
//     });
//
//     // Handle token checks
//     this.tokenCheck$
//       .pipe(
//         takeUntil(this.destroy$),
//         catchError((error) => {
//           console.error('[SessionTimeout] Token check failed:', error);
//           this.logoutUser();
//           return EMPTY;
//         })
//       )
//       .subscribe();
//
//     // Reset timer on user activity during active sessions
//     this.userActivity$
//       .pipe(
//         filter(() => {
//           return (
//             this.isActive$.value &&
//             this.authService.isSignedIn() &&
//             !this.showingWarning$.value
//           );
//         }),
//         takeUntil(this.destroy$)
//       )
//       .subscribe();
//   }
//
//   private async performTokenCheck(): Promise<void> {
//     if (this.authService.isTokenExpiringSoon()) {
//       const refreshSuccess = await this.authService.refreshSession();
//       if (!refreshSuccess) {
//         console.warn('[SessionTimeout] Token refresh failed');
//         throw new Error('Token refresh failed');
//       }
//     }
//   }
//
//   public initialize(): void {
//     if (this.isActive$.value) {
//       return;
//     }
//
//     this.isActive$.next(true);
//   }
//
//   private showWarning(): void {
//     if (this.currentDialogRef || this.showingWarning$.value) {
//       return;
//     }
//
//     this.showingWarning$.next(true);
//
//     // countdown timer
//     const countdown$ = timer(0, 1000).pipe(
//       map((tick) => Math.max(0, this.WARNING_TIMEOUT - tick * 1000)),
//       tap((timeRemaining) => this.warningTimeRemaining$.next(timeRemaining)),
//       takeUntil(this.showingWarning$.pipe(filter((showing) => !showing)))
//     );
//
//     // Start countdown and auto-logout when countdown reaches zero
//     countdown$
//       .pipe(
//         filter((timeRemaining) => timeRemaining === 0),
//         tap(() => {
//           this.logoutUser();
//         }),
//         takeUntil(this.destroy$)
//       )
//       .subscribe();
//
//     this.currentDialogRef = this.dialogService.open(
//       SessionTimeoutDialogComponent,
//       {
//         disableClose: true,
//         hasBackdrop: true,
//         backdropClass: 'session-timeout-backdrop',
//       }
//     );
//
//     this.currentDialogRef.closed
//       .pipe(takeUntil(this.destroy$))
//       .subscribe((result) => {
//         this.currentDialogRef = null;
//         this.handleDialogResult(result);
//       });
//   }
//
//   private handleDialogResult(result?: SessionTimeoutDialogResult): void {
//     this.hideWarning();
//
//     switch (result) {
//       case 'logout':
//       case 'timeout':
//       case 'unauthenticated':
//       case 'error':
//         this.logoutUser();
//         break;
//       case 'continued':
//         break;
//       default:
//         console.log(
//           '[SessionTimeout] Unexpected dialog result, continuing session'
//         );
//         break;
//     }
//   }
//
//   private hideWarning(): void {
//     this.showingWarning$.next(false);
//
//     if (this.currentDialogRef) {
//       this.currentDialogRef.close();
//       this.currentDialogRef = null;
//     }
//   }
//
//   public async resetTimer(): Promise<void> {
//     if (!this.authService.isSignedIn()) return;
//
//     // todo-bt - I don't think we need to do this token check when resetting
//     try {
//       if (this.authService.isTokenExpiringSoon()) {
//         const refreshSuccess = await this.authService.refreshSession();
//         if (!refreshSuccess) {
//           console.warn('[SessionTimeout] Session refresh failed');
//           await this.logoutUser();
//           return;
//         }
//       }
//     } catch (error) {
//       console.error('[SessionTimeout] Error during manual reset:', error);
//       await this.logoutUser();
//     }
//   }
//
//   public stopTimer(): void {
//     this.isActive$.next(false);
//     this.showingWarning$.next(false);
//     this.hideWarning();
//   }
//
//   private async logoutUser(): Promise<void> {
//     try {
//       await this.authService.onSignOut();
//       await this.router.navigate(['/login']);
//     } catch (error) {
//       console.error('[SessionTimeout] Error during logout:', error);
//       await this.router.navigate(['/login']);
//     }
//   }
//
//   ngOnDestroy(): void {
//     this.stopTimer();
//     this.destroy$.next();
//     this.destroy$.complete();
//     this.warningTimeRemaining$.complete();
//     this.isActive$.complete();
//     this.showingWarning$.complete();
//   }
// }
