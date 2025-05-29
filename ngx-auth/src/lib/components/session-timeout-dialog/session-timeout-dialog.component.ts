// import { Component, inject, OnInit, OnDestroy } from '@angular/core';
// import { CommonModule } from '@angular/common';
// import { DialogRef } from '@angular/cdk/dialog';
// import { SessionTimeoutService } from '../../service/session-timeout/session-timeout.service';
// import { Subject, takeUntil } from 'rxjs';
// import { AuthService } from '../../service/auth/auth.service';
// import { filter } from 'rxjs/operators';
//
// @Component({
//   standalone: true,
//   imports: [CommonModule],
//   template: `
//     <div
//       class="fixed inset-0 bg-black bg-opacity-50 dark:bg-opacity-70 flex items-center justify-center z-50"
//     >
//       <div
//         class="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-md w-full mx-4 p-6 border border-gray-200 dark:border-gray-700"
//       >
//         <!-- Header -->
//         <div class="flex items-center mb-4">
//           <div class="flex-shrink-0">
//             <div
//               class="w-10 h-10 bg-amber-100 dark:bg-amber-900/20 rounded-full flex items-center justify-center"
//             >
//               <svg
//                 class="w-5 h-5 text-amber-600 dark:text-amber-400"
//                 fill="none"
//                 stroke="currentColor"
//                 viewBox="0 0 24 24"
//               >
//                 <path
//                   stroke-linecap="round"
//                   stroke-linejoin="round"
//                   stroke-width="2"
//                   d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.962-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"
//                 ></path>
//               </svg>
//             </div>
//           </div>
//           <div class="ml-3">
//             <h3 class="text-lg font-semibold text-gray-900 dark:text-white">
//               Session Timeout Warning
//             </h3>
//           </div>
//         </div>
//         <!-- Content -->
//         <div class="mb-6">
//           <p class="text-gray-600 dark:text-gray-300 mb-3">
//             Your session is about to expire due to inactivity.
//           </p>
//           <!-- Countdown Display -->
//           <div
//             class="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800 rounded-lg p-4 text-center"
//           >
//             <p class="text-sm text-amber-800 dark:text-amber-200 mb-1">
//               Auto-logout in:
//             </p>
//             <p class="text-2xl font-bold text-amber-900 dark:text-amber-100">
//               {{ countdownDisplay }}
//             </p>
//           </div>
//           <p class="text-sm text-gray-500 dark:text-gray-400 mt-3">
//             Click "Continue Session" to remain logged in, or you will be
//             automatically logged out.
//           </p>
//         </div>
//         <!-- Actions -->
//         <div class="flex space-x-3">
//           <button
//             (click)="continueSession()"
//             class="flex-1 bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white font-medium py-2.5 px-4 rounded-lg transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800"
//             type="button"
//           >
//             Continue Session
//           </button>
//           <button
//             (click)="logoutNow()"
//             class="flex-1 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200 font-medium py-2.5 px-4 rounded-lg transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800"
//             type="button"
//           >
//             Logout Now
//           </button>
//         </div>
//       </div>
//     </div>
//   `,
// })
// export class SessionTimeoutDialogComponent implements OnInit, OnDestroy {
//   public timeoutService = inject(SessionTimeoutService);
//   public authService = inject(AuthService);
//   private dialogRef = inject(DialogRef);
//
//   countdownDisplay = '';
//   private destroy$ = new Subject<void>();
//
//   ngOnInit(): void {
//     this.timeoutService.warningTimeRemaining$
//       .pipe(
//         filter(
//           () =>
//             this.timeoutService.showingWarning$.getValue() &&
//             this.authService.isSignedIn()
//         ),
//         takeUntil(this.destroy$)
//       )
//       .subscribe((timeRemaining) => {
//         const seconds = Math.ceil(timeRemaining / 1000);
//         this.countdownDisplay = `${seconds} seconds`;
//
//         // Auto-close dialog if time runs out
//         if (seconds <= 0) {
//           this.dialogRef.close('timeout');
//         }
//       });
//   }
//
//   async continueSession(): Promise<void> {
//     try {
//       if (!this.authService.isSignedIn()) {
//         this.dialogRef.close('unauthenticated');
//         return;
//       }
//
//       await this.timeoutService.resetTimer();
//       this.dialogRef.close('continued');
//     } catch (error) {
//       console.error('[SessionTimeoutDialog] Error continuing session:', error);
//       this.dialogRef.close('error');
//     }
//   }
//
//   logoutNow(): void {
//     this.dialogRef.close('logout');
//   }
//
//   ngOnDestroy(): void {
//     this.destroy$.next();
//     this.destroy$.complete();
//   }
// }
