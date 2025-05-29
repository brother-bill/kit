// import { Injectable, OnDestroy } from '@angular/core';
// import {
//   confirmResetPassword,
//   confirmSignIn,
//   fetchAuthSession,
//   getCurrentUser,
//   resetPassword,
//   signIn,
//   signOut,
//   type AuthUser,
//   type AuthSession,
//   type SignInInput,
//   type JWT,
// } from 'aws-amplify/auth';
// import {
//   BehaviorSubject,
//   map,
//   Subject,
//   takeUntil,
//   skip,
//   distinctUntilChanged,
// } from 'rxjs';
// import { customerAuthConfig } from '../../config/auth.config';
//
// interface NavigationResult {
//   route: string;
//   state?: Record<string, unknown>;
// }
//
// interface FetchAuthSessionOptions {
//   forceRefresh?: boolean;
// }
//
// @Injectable({
//   providedIn: 'root',
// })
// export class AuthService implements OnDestroy {
//   private destroy$ = new Subject<void>();
//   private _session$ = new BehaviorSubject<AuthSession | null>(null);
//   private _user$ = new BehaviorSubject<AuthUser | null>(null);
//
//   isSignedIn$ = this._user$.pipe(
//     map((user) => !!user),
//     distinctUntilChanged()
//   );
//   // synchronous getter
//   isSignedIn(): boolean {
//     return !!this._user$.getValue();
//   }
//
//   session$ = this._session$.asObservable();
//   user$ = this._user$.asObservable();
//
//   constructor() {
//     this._session$
//       .pipe(
//         skip(1), // skip initial null value
//         takeUntil(this.destroy$)
//       )
//       .subscribe((session) => {
//         if (session && session.tokens) {
//           const { tokens } = session;
//           if (tokens.accessToken) {
//             localStorage.setItem('accessToken', tokens.accessToken.toString());
//           }
//           if (tokens.idToken) {
//             localStorage.setItem('idToken', tokens.idToken.toString());
//           }
//         } else {
//           localStorage.removeItem('accessToken');
//           localStorage.removeItem('idToken');
//         }
//       });
//   }
//
//   ngOnDestroy() {
//     this.destroy$.next();
//     this.destroy$.complete();
//   }
//
//   async onSignIn({ username, password }: SignInInput): Promise<string> {
//     const { isSignedIn, nextStep } = await signIn({
//       username,
//       password,
//     });
//
//     if (isSignedIn) {
//       // auth guard will fetch user
//       await this.onFetchAuthSession();
//       return '/account-summary';
//     } else {
//       switch (nextStep.signInStep) {
//         case 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED':
//           sessionStorage.setItem('login-form_temp-username', username);
//           return '/new-password';
//         default:
//           console.log('Unknown next step:', nextStep.signInStep);
//           return '/account-summary';
//       }
//     }
//   }
//
//   async onSignOut(): Promise<void> {
//     try {
//       await signOut({ global: true });
//       this._user$.next(null);
//       this._session$.next(null);
//     } catch (error) {
//       console.error('Error signing out:', error);
//     }
//   }
//
//   async onGetCurrentUser() {
//     const user = await getCurrentUser();
//     if (user) {
//       this._user$.next(user);
//       return user;
//     }
//     return null;
//   }
//
//   /**
//    * Handles password confirmation for first-time login
//    */
//   async onConfirmSignIn(username: string, newPassword: string): Promise<void> {
//     try {
//       const user = await confirmSignIn({
//         challengeResponse: newPassword,
//       });
//       const {
//         nextStep: { signInStep },
//       } = user;
//       if (signInStep === 'DONE') {
//         await this.onFetchAuthSession();
//       }
//       console.log('Password setup successful:', user);
//     } catch (error) {
//       console.log('Error setting password:', error);
//       throw error;
//     }
//   }
//
//   async onFetchAuthSession(options?: FetchAuthSessionOptions): Promise<void> {
//     const session = await fetchAuthSession({
//       forceRefresh: options?.forceRefresh,
//     });
//     this._session$.next(session);
//   }
//
//   async onResetPassword(username: string): Promise<NavigationResult> {
//     const output = await resetPassword({
//       username: username,
//     });
//
//     const { nextStep } = output;
//     const codeDeliveryDetails = nextStep.codeDeliveryDetails;
//
//     switch (nextStep.resetPasswordStep) {
//       case 'CONFIRM_RESET_PASSWORD_WITH_CODE':
//         console.log(
//           `Confirmation code was sent to ${codeDeliveryDetails.deliveryMedium}`
//         );
//         sessionStorage.setItem('login-form_temp-username', username);
//         return {
//           route: '/password-challenge',
//         };
//       case 'DONE':
//         console.log('Successfully reset password.');
//         return {
//           route: '/login',
//         };
//       default:
//         console.log('Unknown next step:', nextStep.resetPasswordStep);
//         return {
//           route: '/login',
//         };
//     }
//   }
//
//   /**
//    * Confirms password reset with verification code
//    */
//   async onConfirmResetPassword(
//     username: string,
//     confirmationCode: string,
//     newPassword: string
//   ): Promise<void> {
//     return confirmResetPassword({
//       confirmationCode,
//       username,
//       newPassword,
//     });
//   }
//
//   /**
//    * Handles iframe login
//    */
//   async handleExternalToken(token: string, idToken: string): Promise<void> {
//     try {
//       const accessTokenPayload = this.decodeJwtToken(token);
//       const username =
//         accessTokenPayload['username'] ||
//         accessTokenPayload['cognito_username'] ||
//         accessTokenPayload['cognito:username'];
//
//       if (!username) {
//         return Promise.reject(
//           new Error('Could not extract username from token')
//         );
//       }
//
//       const clientId = customerAuthConfig.Auth.Cognito.userPoolClientId;
//       localStorage.setItem(
//         `CognitoIdentityServiceProvider.${clientId}.LastAuthUser`,
//         username.toString()
//       );
//       localStorage.setItem(
//         `CognitoIdentityServiceProvider.${clientId}.${username}.accessToken`,
//         token.toString()
//       );
//       localStorage.setItem(
//         `CognitoIdentityServiceProvider.${clientId}.${username}.idToken`,
//         idToken.toString()
//       );
//
//       this._user$.next({
//         username: username.toString(),
//         userId: accessTokenPayload.sub || '',
//       });
//
//       this._session$.next({
//         tokens: {
//           accessToken: {
//             toString: () => token,
//             payload: accessTokenPayload,
//           },
//           idToken: {
//             toString: () => idToken,
//             payload: this.decodeJwtToken(idToken),
//           },
//         },
//       });
//
//       return Promise.resolve();
//     } catch (error) {
//       return Promise.reject(error);
//     }
//   }
//
//   private decodeJwtToken(token: string): JWT['payload'] {
//     try {
//       const base64Url = token.split('.')[1];
//       const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
//       return JSON.parse(window.atob(base64));
//     } catch (error) {
//       console.error('Error decoding JWT token:', error);
//       return {};
//     }
//   }
//
//   /**
//    * Refreshes the auth session and updates tokens
//    * Returns true if refresh was successful, false otherwise
//    */
//   async refreshSession(): Promise<boolean> {
//     try {
//       await this.onFetchAuthSession({ forceRefresh: true });
//       await this.onGetCurrentUser();
//       console.log('[AuthService] Session refreshed successfully');
//       return true;
//     } catch (error: any) {
//       console.error('[AuthService] Error refreshing session:', error);
//       if (
//         error.name === 'NotAuthorizedException' ||
//         error.name === 'TokenExpiredException' ||
//         // Handle both error names that could indicate expired refresh token
//         error.message?.includes('expired')
//       ) {
//         console.warn(
//           '[AuthService] Refresh token expired or invalid, logging out'
//         );
//         await this.onSignOut();
//         return false;
//       }
//
//       return false;
//     }
//   }
//
//   private findRefreshTokenInStorage(): string | null {
//     try {
//       const clientId = customerAuthConfig.Auth.Cognito.userPoolClientId;
//       // Look for a refresh token in localStorage by searching for keys that match the pattern
//       const refreshTokenKey = Object.keys(localStorage).find(
//         (key) => key.includes(clientId) && key.includes('refreshToken')
//       );
//
//       return refreshTokenKey ? localStorage.getItem(refreshTokenKey) : null;
//     } catch (e) {
//       console.error('[AuthService] Error finding refresh token in storage:', e);
//       return null;
//     }
//   }
//
//   /**
//    * Gets token expiration time in milliseconds
//    * Returns 0 if token is invalid or cannot be decoded
//    */
//   getTokenExpirationTime(token: string): number {
//     if (!token) return 0;
//
//     try {
//       const payload = this.decodeJwtToken(token);
//       if (!payload || !payload.exp) return 0;
//
//       // exp is in seconds since epoch, convert to ms
//       return payload.exp * 1000;
//     } catch (error) {
//       console.error('[AuthService] Error getting token expiration:', error);
//       return 0;
//     }
//   }
//
//   /**
//    * Checks if the current token is expired or about to expire in the next X minutes
//    */
//   isTokenExpiringSoon(expiryBuffer = 5 * 60 * 1000): boolean {
//     const accessToken = localStorage.getItem('accessToken');
//     if (!accessToken) return true;
//
//     const expirationTime = this.getTokenExpirationTime(accessToken);
//     if (!expirationTime) return true;
//
//     const bufferedExpiry = expirationTime - expiryBuffer;
//     return Date.now() >= bufferedExpiry;
//   }
// }
