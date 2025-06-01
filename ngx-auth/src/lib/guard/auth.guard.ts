// import { Injectable } from '@angular/core';
// import { CanActivate, Router } from '@angular/router';
// import { AuthService } from '../service/auth/auth.service';
//
// @Injectable({
//   providedIn: 'root',
// })
// export class AuthGuard implements CanActivate {
//   constructor(private authService: AuthService, private router: Router) {}
//
//   async canActivate(): Promise<boolean> {
//     try {
//       const user = await this.authService.onGetCurrentUser();
//       if (user) {
//         return true; // User is authenticated, allow access
//       } else {
//         // User is not authenticated, redirect to login
//         this.router.navigate(['/login']);
//         return false;
//       }
//     } catch {
//       this.router.navigate(['/login']);
//       return false;
//     }
//   }
// }
