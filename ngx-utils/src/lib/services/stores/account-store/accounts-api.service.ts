// import { Injectable } from '@angular/core';
// import { Observable, of } from 'rxjs';
// import { delay } from 'rxjs/operators';
// import {
//     Account,
//     CreateAccountData,
//     UpdateAccountData,
// } from './account-store.service';
// import { generateId } from '@singularity/ngx-utils';
//
// // TODO-BT Mocked
// @Injectable({
//     providedIn: 'root',
// })
// export class AccountsApiService {
//     createAccount(data: CreateAccountData): Observable<Account> {
//         // Simulate API call
//         const newAccount: Account = {
//             id: generateId(),
//             name: data.name,
//             type: data.type,
//             balance: data.balance,
//             createdAt: new Date(),
//             updatedAt: new Date(),
//         };
//         return of(newAccount).pipe(delay(1000));
//     }
//
//     readAccounts(): Observable<Account[]> {
//         const accounts: Account[] = [
//             {
//                 id: '1',
//                 name: 'Primary Checking',
//                 type: 'checking',
//                 balance: 2543.67,
//                 createdAt: new Date(),
//                 updatedAt: new Date(),
//             },
//             {
//                 id: '2',
//                 name: 'Savings Account',
//                 type: 'savings',
//                 balance: 15750.42,
//                 createdAt: new Date(),
//                 updatedAt: new Date(),
//             },
//             {
//                 id: '3',
//                 name: 'Visa Platinum',
//                 type: 'credit',
//                 balance: -4325.19,
//                 createdAt: new Date(),
//                 updatedAt: new Date(),
//             },
//             {
//                 id: '4',
//                 name: 'Investment Portfolio',
//                 type: 'investment',
//                 balance: 127890.52,
//                 createdAt: new Date(),
//                 updatedAt: new Date(),
//             },
//             {
//                 id: '5',
//                 name: 'Home Mortgage',
//                 type: 'mortgage',
//                 balance: -245000.0,
//                 createdAt: new Date(),
//                 updatedAt: new Date(),
//             },
//         ];
//
//         return of(accounts).pipe(delay(1000));
//     }
//
//     updateAccount(data: UpdateAccountData): Observable<Account> {
//         return of({
//             id: data.id,
//             name: data.changes.name || 'Updated Account',
//             type: data.changes.type || 'checking',
//             balance: data.changes.balance || 0,
//             createdAt: new Date(),
//             updatedAt: new Date(),
//         }).pipe(delay(1000));
//     }
//
//     deleteAccount(id: string): Observable<string> {
//         return of(id).pipe(delay(1000));
//     }
// }
