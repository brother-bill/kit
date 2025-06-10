// import { Injectable } from '@angular/core';
// import { CanActivate, Router } from '@angular/router';
// // import { AuthService } from '../service/auth/auth.service';
//
// @Injectable({
//     providedIn: 'root',
// })
// export class UnauthGuard implements CanActivate {
//     constructor(private authService: AuthService, private router: Router) {}
//
//     async canActivate(): Promise<boolean> {
//         try {
//             const user = await this.authService.onGetCurrentUser();
//             if (!user) {
//                 // User is not authenticated, allow access to login routes
//                 return true;
//             } else {
//                 // User is already authenticated, redirect to dashboard
//                 this.router.navigate(['/account-summary']);
//                 return false;
//             }
//         } catch {
//             // Error occurred, default to allowing access to login routes
//             return true;
//         }
//     }
// }
