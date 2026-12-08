import {
  NoahPageHeadingComponent,
  NoahButtonComponent,
  NoahFloatingActionsComponent,
  NoahInputComponent,
  NoahReadonlyFieldComponent,
  NoahSelectComponent,
  NoahStatusLineComponent,
  type NoahSelectOption,
} from '@dandy1103/ui';
import { Component, inject } from '@angular/core';
import { ToastService } from '@dandy1103/common';
import type { ManagedSystem } from '../../core/apps-catalog-api.service';
import { SystemsStore } from './systems.store';

@Component({
  selector: 'app-systems',
  standalone: true,
  imports: [
    NoahPageHeadingComponent,
    NoahButtonComponent,
    NoahFloatingActionsComponent,
    NoahInputComponent,
    NoahReadonlyFieldComponent,
    NoahSelectComponent,
    NoahStatusLineComponent,
  ],
  providers: [SystemsStore],
  templateUrl: './systems.component.html',
})
export class SystemsComponent {
  private readonly systemsStore = inject(SystemsStore);
  private readonly toast = inject(ToastService);

  readonly status = this.systemsStore.status;
  readonly canEdit = this.systemsStore.canEdit;
  readonly isEditing = this.systemsStore.isEditing;
  readonly isSaving = this.systemsStore.isSaving;
  readonly statusOptions: readonly NoahSelectOption[] = [
    { value: 'true', label: '上線' },
    { value: 'false', label: '未開' },
  ];

  get portalHome(): string {
    return '/portal';
  }

  get displayedSystems(): ManagedSystem[] {
    return this.systemsStore.displayedSystems;
  }

  constructor() {
    void this.systemsStore.loadSystems();
  }

  englishSystemName(repo: string): string {
    return this.systemsStore.englishSystemName(repo);
  }

  handleSystemsPrimaryAction(): void {
    if (this.isEditing()) {
      void this.saveSystems();
      return;
    }
    this.startSystemsEdit();
  }

  startSystemsEdit(): void {
    this.systemsStore.startSystemsEdit();
  }

  cancelSystemsEdit(): void {
    this.systemsStore.cancelSystemsEdit();
  }

  async saveSystems(): Promise<void> {
    const result = await this.systemsStore.saveSystems();
    if (!result.success) {
      if (result.message === '已取消。' || result.message === '目前無法儲存。') return;
      this.toast.showError('儲存失敗', result.message);
      return;
    }
    this.toast.showSuccess('系統清單已儲存');
  }

  updateSystemName(system: ManagedSystem, event: Event): void {
    this.systemsStore.updateSystemName(system, this.readInputValue(event));
  }

  updateSystemUrl(system: ManagedSystem, event: Event): void {
    this.systemsStore.updateSystemUrl(system, this.readInputValue(event));
  }

  updateSystemOnline(system: ManagedSystem, value: string): void {
    this.systemsStore.updateSystemOnline(system, value === 'true');
  }

  private readInputValue(event: Event): string {
    const target = event.target;
    if (target instanceof HTMLInputElement) return target.value;
    return '';
  }
}
