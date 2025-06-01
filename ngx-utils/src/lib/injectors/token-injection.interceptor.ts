// /* eslint-disable @typescript-eslint/no-explicit-any */
// import { HttpEvent, HttpHandlerFn, HttpRequest } from '@angular/common/http';
// // import { fetchAuthSession } from 'aws-amplify/auth';
// import { from, Observable, switchMap } from 'rxjs';
//
// /**
//  * Interceptor that adds an Authorization header with the current auth token to API requests
//  */
// export function tokenInjectionInterceptor(
//   req: HttpRequest<unknown>,
//   next: HttpHandlerFn
// ): Observable<HttpEvent<unknown>> {
//   return from(getAuthToken()).pipe(
//     switchMap((token: string | null) => {
//       if (token) {
//         const authReq = req.clone({
//           setHeaders: { Authorization: `Bearer ${token}` },
//         });
//         return next(authReq);
//       } else {
//         return next(req);
//       }
//     })
//   );
// }
//
// /**
//  * Helper function to get the current auth token
//  */
// async function getAuthToken(): Promise<string | null> {
//   try {
//     const session = await fetchAuthSession();
//     const tokens: any = session?.tokens;
//     const accessToken = tokens?.accessToken?.toString();
//
//     if (accessToken) {
//       return accessToken;
//     }
//
//     return null;
//   } catch (error) {
//     console.error('Error fetching auth token:', error);
//     return null;
//   }
// }
