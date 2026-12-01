import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { OperationLoadingService } from '@dandy1103/common';
import {
  type AccountPermission,
  type PermissionDefinition,
} from '../../core/apps-catalog-api.service';
import { PermissionsApiService } from './permissions-api.service';
import type { PermissionsOperationResult } from './permissions.model';

@Injectable()
export class PermissionsStore {
  private readonly api = inject(PermissionsApiService);
  private readonly abortController = new AbortController();
  readonly loading = inject(OperationLoadingService).create(this.abortController.signal);

  readonly status = signal('');
  readonly isSaving = signal(false);
  readonly accounts = signal<AccountPermission[]>([]);
  readonly definitions = signal<PermissionDefinition[]>([]);
  readonly currentAccountId = signal('');
  readonly isAdmin = signal(false);
  readonly selectedAccount = signal<AccountPermission | null>(null);
  readonly editingPermissions = signal<string[]>([]);
  readonly editingAdmin = signal(false);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.abortController.abort());
  }

  async loadPermissions(): Promise<void> {
    try {
      const result = await this.loading.run(() =>
        this.api.loadAccountPermissions(this.abortController.signal),
      );
      if (!result.ok) {
        if (!result.aborted) this.status.set(result.message || '無法讀取帳號權限，請確認權限 API 已啟動。');
        return;
      }

      this.applyPermissionsSnapshot(result.permissions.accounts, result.permissions.definitions, result.permissions.currentAccountId, result.permissions.isAdmin);
      this.status.set('');
    } catch (error) {
      if (!this.abortController.signal.aborted) {
        this.status.set((error instanceof Error && error.message.trim()) || '無法讀取帳號權限，請確認權限 API 已啟動。');
      }
    }
  }

  startPermissionEdit(account: AccountPermission): boolean {
    if (this.isSaving() || (account.admin && !this.isAdmin()) || account.id === this.currentAccountId()) {
      return false;
    }

    this.selectedAccount.set(account);
    this.editingAdmin.set(account.admin);
    this.editingPermissions.set(account.admin ? [] : [...account.permissions]);
    return true;
  }

  closePermissionEdit(): void {
    if (this.isSaving()) return;
    this.selectedAccount.set(null);
  }

  togglePermission(key: string, checked: boolean): void {
    this.editingPermissions.update((permissions) =>
      checked
        ? [...new Set([...permissions, key])]
        : permissions.filter((permission) => permission !== key),
    );
  }

  toggleAdmin(checked: boolean): void {
    if (!this.isAdmin()) return;
    this.editingAdmin.set(checked);
  }

  async saveAccountPermissions(): Promise<PermissionsOperationResult> {
    const selected = this.selectedAccount();
    if (!selected || this.isSaving()) {
      return { success: false, message: '目前無法儲存。' };
    }

    this.isSaving.set(true);
    try {
      const update = { id: selected.id, permissions: this.editingPermissions() };
      const result = await this.loading.run(() =>
        this.api.saveAccountPermissions(
          [this.isAdmin() ? { ...update, admin: this.editingAdmin() } : update],
          this.abortController.signal,
        ),
      );
      if (!result.ok) {
        if (result.aborted) return { success: false, message: '已取消。' };
        return { success: false, message: result.message };
      }

      this.applyPermissionsSnapshot(
        result.permissions.accounts,
        result.permissions.definitions,
        result.permissions.currentAccountId,
        result.permissions.isAdmin,
      );
      this.selectedAccount.set(null);
      return { success: true };
    } catch (error) {
      if (this.abortController.signal.aborted) {
        return { success: false, message: '已取消。' };
      }
      return {
        success: false,
        message: (error instanceof Error && error.message.trim()) || '請稍後再試。',
      };
    } finally {
      this.isSaving.set(false);
    }
  }

  permissionLabel(key: string): string {
    return this.definitions().find((permission) => permission.key === key)?.label ?? key;
  }

  private applyPermissionsSnapshot(
    accounts: AccountPermission[],
    definitions: PermissionDefinition[],
    currentAccountId: string,
    isAdmin: boolean,
  ): void {
    this.accounts.set(this.visibleHumanAccounts(accounts));
    this.definitions.set(definitions);
    this.currentAccountId.set(currentAccountId);
    this.isAdmin.set(isAdmin);
  }

  private visibleHumanAccounts(accounts: AccountPermission[]): AccountPermission[] {
    return accounts
      .filter((account) => !account.name.trim().toLocaleLowerCase().startsWith('service-account-'))
      .map((account) => ({ ...account, permissions: [...account.permissions] }));
  }
}
