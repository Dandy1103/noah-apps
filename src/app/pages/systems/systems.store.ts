import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { OperationLoadingService } from '@dandy1103/common';
import { AppsCatalogApiService, type ManagedSystem } from '../../core/apps-catalog-api.service';
import { SystemsApiService } from './systems-api.service';
import type { SystemsOperationResult } from './systems.model';

const SYSTEM_ACRONYMS = new Set(['hrm', 'crm', 'erp', 'itsm', 'lms']);

const BACKUP_SYSTEMS: ManagedSystem[] = [
  { name: '入口', repo: 'noah-portal', url: 'https://noah-platform.dandy-cheng.com/portal/', audience: '全員', online: true },
  { name: '人資管理', repo: 'noah-hrm', url: 'https://noahhrm.dandy-cheng.com/', audience: '人資', online: true },
  { name: '公告', repo: 'noah-notice', url: '', audience: '尚未開放', online: false },
  { name: '通知', repo: 'noah-notify', url: '', audience: '尚未開放', online: false },
  { name: '文件', repo: 'noah-docs', url: '', audience: '尚未開放', online: false },
  { name: '行事曆', repo: 'noah-calendar', url: '', audience: '尚未開放', online: false },
  { name: '帳號管理', repo: 'noah-account', url: '', audience: '尚未開放', online: false },
  { name: '應用管理', repo: 'noah-apps', url: '', audience: '系統管理員', online: false },
  { name: '客戶關係', repo: 'noah-crm', url: '', audience: '尚未開放', online: false },
  { name: '財務會計', repo: 'noah-erp', url: '', audience: '尚未開放', online: false },
  { name: '資訊服務', repo: 'noah-itsm', url: '', audience: '尚未開放', online: false },
  { name: '教育訓練', repo: 'noah-lms', url: '', audience: '尚未開放', online: false },
  { name: '簽核', repo: 'noah-approval', url: '', audience: '尚未開放', online: false },
  { name: '總務行政', repo: 'noah-affairs', url: '', audience: '尚未開放', online: false },
  { name: '薪資', repo: 'noah-payroll', url: '', audience: '尚未開放', online: false },
  { name: '專案管理', repo: 'noah-project', url: '', audience: '尚未開放', online: false },
];

@Injectable()
export class SystemsStore {
  private readonly api = inject(SystemsApiService);
  private readonly appsCatalogApi = inject(AppsCatalogApiService);
  private readonly abortController = new AbortController();
  readonly loading = inject(OperationLoadingService).create(this.abortController.signal);

  private readonly draftSystems = signal<ManagedSystem[] | null>(null);
  private systems: ManagedSystem[] = [];

  readonly status = signal('');
  readonly canEdit = signal(false);
  readonly isSaving = signal(false);
  readonly isEditing = computed(() => this.draftSystems() !== null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.abortController.abort());
  }

  get displayedSystems(): ManagedSystem[] {
    return this.draftSystems() ?? this.systems;
  }

  englishSystemName(repo: string): string {
    return repo
      .replace(/^noah-/, '')
      .split('-')
      .map((word) =>
        SYSTEM_ACRONYMS.has(word)
          ? word.toUpperCase()
          : word.charAt(0).toUpperCase() + word.slice(1),
      )
      .join(' ');
  }

  async loadSystems(): Promise<void> {
    try {
      const result = await this.loading.run(() =>
        this.api.loadSystemsCatalog(this.abortController.signal),
      );
      if (!result.ok) {
        if (result.aborted) return;
        this.applyBackupSystems();
        return;
      }

      this.systems = result.catalog.systems;
      this.canEdit.set(true);
      this.status.set('');
    } catch {
      if (!this.abortController.signal.aborted) {
        this.applyBackupSystems();
      }
    }
  }

  startSystemsEdit(): void {
    if (!this.canEdit() || this.isEditing()) return;
    this.status.set('');
    this.draftSystems.set(this.systems.map((system) => ({ ...system })));
  }

  cancelSystemsEdit(): void {
    if (!this.isEditing() || this.isSaving()) return;
    this.draftSystems.set(null);
    this.status.set('');
  }

  async saveSystems(): Promise<SystemsOperationResult> {
    const draft = this.draftSystems();
    if (!this.canEdit() || !draft || this.isSaving()) {
      return { success: false, message: '目前無法儲存。' };
    }

    this.isSaving.set(true);
    this.status.set('');

    try {
      const systems = draft.map((system) => ({
        ...system,
        name: system.name.trim(),
        url: system.url.trim(),
      }));
      const result = await this.loading.run(() =>
        this.api.saveManagedSystems(systems, this.abortController.signal),
      );
      if (!result.ok) {
        if (result.aborted) return { success: false, message: '已取消。' };
        return { success: false, message: result.message };
      }

      this.systems = result.catalog.systems;
      this.appsCatalogApi.refreshManagedCatalog();
      this.draftSystems.set(null);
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

  updateSystemName(system: ManagedSystem, value: string): void {
    if (!this.isEditing() || this.isSaving()) return;
    system.name = value;
  }

  updateSystemUrl(system: ManagedSystem, value: string): void {
    if (!this.isEditing() || this.isSaving()) return;
    system.url = value;
  }

  updateSystemOnline(system: ManagedSystem, online: boolean): void {
    if (!this.isEditing() || this.isSaving()) return;
    system.online = online;
  }

  private applyBackupSystems(): void {
    this.systems = BACKUP_SYSTEMS.map((app) => ({ ...app }));
    this.canEdit.set(false);
    this.status.set('API 沒有回應，現在顯示的是專案裡的備份。');
  }
}
