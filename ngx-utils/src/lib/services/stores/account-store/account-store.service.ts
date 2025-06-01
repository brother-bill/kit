// import { Injectable } from '@angular/core';
// import { Action, BaseStore } from '../base-store/base-store.service';
// import {
//   Account,
//   AccountsState,
//   ActionTypes,
//   UpdateAccountData,
// } from '../../../models/account.model';
// import { AccountsApiService } from '../../api/accounts-api/accounts-api.service';
// import { catchError, map } from 'rxjs/operators';
//
// @Injectable({
//   providedIn: 'root',
// })
// export class AccountsStore extends BaseStore<AccountsState> {
//   readonly accounts$ = this.select((state) => state.accounts);
//   readonly selectedAccountId$ = this.select((state) => state.selectedAccountId);
//   readonly loading$ = this.select((state) => state.loading);
//   readonly error$ = this.select((state) => state.error);
//
//   readonly selectedAccount$ = this.select((state) => {
//     const { accounts, selectedAccountId } = state;
//     return selectedAccountId
//       ? accounts.find((a) => a.id === selectedAccountId)
//       : null;
//   });
//
//   /// Filtered selectors
//   readonly savingsAccounts$ = this.select((state) =>
//     state.accounts.filter((account) => account.type === 'savings')
//   );
//   readonly checkingAccounts$ = this.select((state) =>
//     state.accounts.filter((account) => account.type === 'checking')
//   );
//   readonly investmentAccounts$ = this.select((state) =>
//     state.accounts.filter((account) => account.type === 'investment')
//   );
//
//   // Action Creators
//   private readonly loadAccountsRequest = this.createAction(
//     ActionTypes.LOAD_ACCOUNTS_REQUEST
//   );
//   private readonly loadAccountsSuccess = this.createAction<Account[]>(
//     ActionTypes.LOAD_ACCOUNTS_SUCCESS
//   );
//   private readonly loadAccountsFailure = this.createAction<string>(
//     ActionTypes.LOAD_ACCOUNTS_FAILURE
//   );
//   private readonly createAccountRequest = this.createAction<CreateAccountData>(
//     ActionTypes.CREATE_ACCOUNT_REQUEST
//   );
//   private readonly createAccountSuccess = this.createAction<Account>(
//     ActionTypes.CREATE_ACCOUNT_SUCCESS
//   );
//   private readonly createAccountFailure = this.createAction<string>(
//     ActionTypes.CREATE_ACCOUNT_FAILURE
//   );
//   private readonly updateAccountRequest = this.createAction<UpdateAccountData>(
//     ActionTypes.UPDATE_ACCOUNT_REQUEST
//   );
//   private readonly updateAccountSuccess = this.createAction<Account>(
//     ActionTypes.UPDATE_ACCOUNT_SUCCESS
//   );
//   private readonly updateAccountFailure = this.createAction<string>(
//     ActionTypes.UPDATE_ACCOUNT_FAILURE
//   );
//   private readonly deleteAccountRequest = this.createAction<string>(
//     ActionTypes.DELETE_ACCOUNT_REQUEST
//   );
//   private readonly deleteAccountSuccess = this.createAction<string>(
//     ActionTypes.DELETE_ACCOUNT_SUCCESS
//   );
//   private readonly deleteAccountFailure = this.createAction<string>(
//     ActionTypes.DELETE_ACCOUNT_FAILURE
//   );
//
//   // other actions
//   private readonly selectAccountAction = this.createAction<string>(
//     ActionTypes.SELECT_ACCOUNT
//   );
//   private readonly resetAction = this.createAction(ActionTypes.RESET);
//
//   constructor(private accountsApi: AccountsApiService) {
//     super({
//       accounts: [],
//       selectedAccountId: null,
//       loading: false,
//       error: null,
//     });
//   }
//
//   // Public methods for dispatching actions
//   loadAccounts(): void {
//     this.dispatch(this.loadAccountsRequest());
//   }
//
//   createAccount(data: CreateAccountData): void {
//     this.dispatch(this.createAccountRequest(data));
//   }
//
//   updateAccount(
//     id: string,
//     changes: Partial<Omit<Account, 'id' | 'createdAt' | 'updatedAt'>>
//   ): void {
//     this.dispatch(this.updateAccountRequest({ id, changes }));
//   }
//
//   deleteAccount(id: string): void {
//     this.dispatch(this.deleteAccountRequest(id));
//   }
//
//   selectAccount(id: string): void {
//     this.dispatch(this.selectAccountAction(id));
//   }
//
//   reset(): void {
//     this.dispatch(this.resetAction());
//   }
//
//   protected reducer(state: AccountsState, action: Action): AccountsState {
//     switch (action.type) {
//       case ActionTypes.LOAD_ACCOUNTS_REQUEST:
//       case ActionTypes.CREATE_ACCOUNT_REQUEST:
//       case ActionTypes.UPDATE_ACCOUNT_REQUEST:
//       case ActionTypes.DELETE_ACCOUNT_REQUEST:
//         return {
//           ...state,
//           loading: true,
//           error: null,
//         };
//       case ActionTypes.LOAD_ACCOUNTS_SUCCESS:
//         return {
//           ...state,
//           accounts: action.payload as Account[],
//           loading: false,
//         };
//       case ActionTypes.CREATE_ACCOUNT_SUCCESS:
//         return {
//           ...state,
//           accounts: [...state.accounts, action.payload as Account],
//           loading: false,
//         };
//       case ActionTypes.UPDATE_ACCOUNT_SUCCESS: {
//         const updatedAccount = action.payload as Account;
//         return {
//           ...state,
//           accounts: state.accounts.map((account) =>
//             account.id === updatedAccount.id ? updatedAccount : account
//           ),
//           loading: false,
//         };
//       }
//       case ActionTypes.DELETE_ACCOUNT_SUCCESS: {
//         const deletedId = action.payload as string;
//         return {
//           ...state,
//           accounts: state.accounts.filter(
//             (account) => account.id !== deletedId
//           ),
//           selectedAccountId:
//             state.selectedAccountId === deletedId
//               ? null
//               : state.selectedAccountId,
//           loading: false,
//         };
//       }
//       case ActionTypes.LOAD_ACCOUNTS_FAILURE:
//       case ActionTypes.CREATE_ACCOUNT_FAILURE:
//       case ActionTypes.UPDATE_ACCOUNT_FAILURE:
//       case ActionTypes.DELETE_ACCOUNT_FAILURE:
//         return {
//           ...state,
//           loading: false,
//           error: action.payload as string,
//         };
//       case ActionTypes.SELECT_ACCOUNT:
//         return {
//           ...state,
//           selectedAccountId: action.payload as string,
//         };
//       case ActionTypes.RESET:
//         return {
//           accounts: [],
//           selectedAccountId: null,
//           loading: false,
//           error: null,
//         };
//       default:
//         return state;
//     }
//   }
//
//   protected override setupEffects(): void {
//     this.createEffect(ActionTypes.LOAD_ACCOUNTS_REQUEST, () =>
//       this.accountsApi.getAccounts().pipe(
//         map((accounts) => this.loadAccountsSuccess(accounts)),
//         catchError((error) => [
//           this.loadAccountsFailure(error.message || 'Failed to load accounts'),
//         ])
//       )
//     );
//
//     this.createEffect<CreateAccountData>(
//       ActionTypes.CREATE_ACCOUNT_REQUEST,
//       (action) =>
//         this.accountsApi
//           .createAccount(action.payload as CreateAccountData)
//           .pipe(
//             map((account) => this.createAccountSuccess(account)),
//             catchError((error) => [
//               this.createAccountFailure(
//                 error.message || 'Failed to create account'
//               ),
//             ])
//           )
//     );
//
//     this.createEffect(ActionTypes.UPDATE_ACCOUNT_REQUEST, (action) =>
//       this.accountsApi.updateAccount(action.payload as UpdateAccountData).pipe(
//         map((account) => this.updateAccountSuccess(account)),
//         catchError((error) => [
//           this.updateAccountFailure(
//             error.message || 'Failed to update account'
//           ),
//         ])
//       )
//     );
//
//     this.createEffect(ActionTypes.DELETE_ACCOUNT_REQUEST, (action) =>
//       this.accountsApi.deleteAccount(action.payload as string).pipe(
//         map(() => this.deleteAccountSuccess(action.payload as string)),
//         catchError((error) => [
//           this.deleteAccountFailure(
//             error.message || 'Failed to delete account'
//           ),
//         ])
//       )
//     );
//   }
// }
