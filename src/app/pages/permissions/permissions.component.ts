import {
  NoahPageHeadingComponent,
  NoahButtonComponent,
  NoahChipComponent,
  NoahDialogComponent,
  NoahInputComponent,
  NoahOptionCardComponent,
  NoahOptionGridComponent,
  NoahStatusLineComponent,
  NoahTableComponent,
  NoahTableHeaderComponent,
} from '@dandy1103/ui';
import type { NoahTableHeader } from '@dandy1103/ui';
import { Component, computed, inject, signal } from '@angular/core';
import { ToastService } from '@dandy1103/common';
import type { AccountPermission } from '../../core/apps-catalog-api.service';
import { PermissionsStore } from './permissions.store';

const PERMISSION_TABLE_HEADERS: NoahTableHeader[] = ['帳號', '目前權限', '操作'];

@Component({
  selector: 'app-permissions',
  standalone: true,
  imports: [
    NoahPageHeadingComponent,
    NoahButtonComponent,
    NoahChipComponent,
    NoahDialogComponent,
    NoahInputComponent,
    NoahOptionCardComponent,
    NoahOptionGridComponent,
    NoahStatusLineComponent,
    NoahTableComponent,
    NoahTableHeaderComponent,
  ],
  providers: [PermissionsStore],
  templateUrl: './permissions.component.html',
})
export class PermissionsComponent {
  private readonly permissionsStore = inject(PermissionsStore);
  private readonly toast = inject(ToastService);

  readonly status = this.permissionsStore.status;
  readonly tableHeaders = PERMISSION_TABLE_HEADERS;
  readonly search = signal('');
  readonly isSaving = this.permissionsStore.isSaving;
  readonly accounts = this.permissionsStore.accounts;
  readonly definitions = this.permissionsStore.definitions;
  readonly currentAccountId = this.permissionsStore.currentAccountId;
  readonly isAdmin = this.permissionsStore.isAdmin;
  readonly selectedAccount = this.permissionsStore.selectedAccount;
  readonly editingPermissions = this.permissionsStore.editingPermissions;
  readonly editingAdmin = this.permissionsStore.editingAdmin;
  readonly dialogSubtitle = computed(() => {
    const account = this.selectedAccount();
    return account ? `${account.name} · ${account.email}` : '';
  });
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

  togglePermission(key: string, checked: boolean): void {
    this.permissionsStore.togglePermission(key, checked);
  }

  toggleAdmin(checked: boolean): void {
    this.permissionsStore.toggleAdmin(checked);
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
