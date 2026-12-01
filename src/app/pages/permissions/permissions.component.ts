import {
  NoahPageHeadingComponent,
  NoahButtonComponent,
  NoahInputComponent,
  NoahDialogComponent,
} from '@dandy1103/ui';
import { Component, computed, inject, signal } from '@angular/core';
import { ToastService } from '@dandy1103/common';
import type { AccountPermission } from '../../core/apps-catalog-api.service';
import { PermissionsStore } from '../../core/permissions.store';

@Component({
  selector: 'app-permissions',
  standalone: true,
  imports: [NoahPageHeadingComponent, NoahButtonComponent, NoahInputComponent, NoahDialogComponent],
  providers: [PermissionsStore],
  templateUrl: './permissions.component.html',
})
export class PermissionsComponent {
  private readonly permissionsStore = inject(PermissionsStore);
  private readonly toast = inject(ToastService);

  readonly status = this.permissionsStore.status;
  readonly search = signal('');
  readonly isSaving = this.permissionsStore.isSaving;
  readonly accounts = this.permissionsStore.accounts;
  readonly definitions = this.permissionsStore.definitions;
  readonly currentAccountId = this.permissionsStore.currentAccountId;
  readonly isAdmin = this.permissionsStore.isAdmin;
  readonly selectedAccount = this.permissionsStore.selectedAccount;
  readonly editingPermissions = this.permissionsStore.editingPermissions;
  readonly editingAdmin = this.permissionsStore.editingAdmin;
  readonly filteredAccounts = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    if (!query) return this.accounts();
    return this.accounts().filter((account) =>
      `${account.name} ${account.email}`.toLocaleLowerCase().includes(query),
    );
  });

  get portalHome(): string {
    return '/portal';
  }

  constructor() {
    void this.permissionsStore.loadPermissions();
  }

  updateAccountSearch(event: Event): void {
    const target = event.target;
    this.search.set(target instanceof HTMLInputElement ? target.value : '');
  }

  startPermissionEdit(account: AccountPermission): void {
    this.permissionsStore.startPermissionEdit(account);
  }

  closePermissionEdit(): void {
    this.permissionsStore.closePermissionEdit();
  }

  togglePermission(key: string, event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) return;
    this.permissionsStore.togglePermission(key, event.target.checked);
  }

  toggleAdmin(event: Event): void {
    if (!(event.target instanceof HTMLInputElement)) return;
    this.permissionsStore.toggleAdmin(event.target.checked);
  }

  permissionLabel(key: string): string {
    return this.permissionsStore.permissionLabel(key);
  }

  async saveAccountPermissions(): Promise<void> {
    const result = await this.permissionsStore.saveAccountPermissions();
    if (!result.success) {
      if (result.message === '已取消。' || result.message === '目前無法儲存。') return;
      this.toast.showError('儲存失敗', result.message);
      return;
    }
    this.toast.showSuccess('權限已儲存');
  }
}
