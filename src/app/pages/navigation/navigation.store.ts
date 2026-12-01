import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { OperationLoadingService } from '@dandy1103/common';
import type { NoahSelectOption } from '@dandy1103/ui';
import {
  AppsCatalogApiService,
  type ManagedSystem,
  type NavGroupRecord,
} from '../../core/apps-catalog-api.service';
import { NavigationApiService } from './navigation-api.service';
import type {
  DraftGroup,
  DraftLink,
  DraftSection,
  NavigationOperationResult,
} from './navigation.model';

@Injectable()
export class NavigationStore {
  private readonly api = inject(NavigationApiService);
  private readonly appsCatalogApi = inject(AppsCatalogApiService);
  private readonly abortController = new AbortController();
  readonly loading = inject(OperationLoadingService).create(this.abortController.signal);

  private readonly draftGroups = signal<DraftGroup[] | null>(null);
  private readonly systemOptions = signal<readonly NoahSelectOption[]>([]);
  private savedGroups: DraftGroup[] = [];
  private systems: ManagedSystem[] = [];
  private nextDraftKey = 0;

  readonly status = signal('');
  readonly isSaving = signal(false);
  readonly isReady = signal(false);
  readonly selectedKey = signal<number | null>(null);
  readonly isEditing = computed(() => this.draftGroups() !== null);
  readonly availableSystemOptions = computed(() => {
    const assigned = new Set(this.groups.map((group) => group.app));
    return this.systemOptions().filter(({ value }) => value !== 'noah-portal' && !assigned.has(value));
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.abortController.abort());
  }

  get groups(): DraftGroup[] {
    return this.draftGroups() ?? this.savedGroups;
  }

  selectedNavigationGroup(): DraftGroup | null {
    const key = this.selectedKey();
    return this.groups.find((group) => group.key === key) ?? null;
  }

  navigationSystemName(repo: string): string {
    return this.systems.find((system) => system.repo === repo)?.name ?? '';
  }

  navigationGroupName(group: DraftGroup): string {
    return this.navigationSystemName(group.app) || group.label || '未命名群組';
  }

  async loadNavigation(): Promise<void> {
    try {
      const result = await this.loading.run(() =>
        this.api.loadNavigationCatalog(this.abortController.signal),
      );
      if (!result.ok) {
        if (!result.aborted) {
          this.status.set('無法讀取導覽。請確認 API 有啟動。');
        }
        return;
      }

      this.applyNavigationCatalog(result.catalog.systems, result.catalog.groups);
      this.status.set('');
    } catch {
      if (!this.abortController.signal.aborted) {
        this.status.set('無法讀取導覽。請確認 API 有啟動。');
      }
    }
  }

  startNavigationEdit(): void {
    if (!this.isReady() || this.isEditing()) return;
    this.status.set('');
    this.draftGroups.set(this.savedGroups.map((group) => this.cloneDraftGroup(group)));
  }

  cancelNavigationEdit(): void {
    if (!this.isEditing() || this.isSaving()) return;
    this.clearNavigationDraft();
    if (!this.selectedNavigationGroup()) {
      this.selectedKey.set(this.savedGroups[0]?.key ?? null);
    }
    this.status.set('');
  }

  async saveNavigation(): Promise<NavigationOperationResult> {
    if (!this.isEditing() || this.isSaving()) {
      return { success: false, message: '目前無法儲存。' };
    }

    this.isSaving.set(true);
    this.status.set('');

    try {
      const result = await this.loading.run(() =>
        this.api.saveNavigationGroups(this.buildNavigationPayload(), this.abortController.signal),
      );
      if (!result.ok) {
        if (result.aborted) return { success: false, message: '已取消。' };
        return { success: false, message: result.message };
      }

      this.applyNavigationCatalog(result.catalog.systems, result.catalog.groups);
      this.clearNavigationDraft();
      this.appsCatalogApi.refreshManagedCatalog();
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

  selectNavigationGroup(key: number): boolean {
    if (this.selectedKey() === key) return false;
    this.selectedKey.set(key);
    return true;
  }

  addNavigationGroup(app: string): DraftSection | null {
    const draft = this.draftGroups();
    if (!draft || this.isSaving()) return null;

    const system = this.availableSystemOptions().find((option) => option.value === app);
    if (!system) return null;

    const section: DraftSection = { key: this.createDraftKey(), title: '', links: [] };
    const group: DraftGroup = {
      key: this.createDraftKey(),
      label: system.label,
      app: system.value,
      sections: [section],
    };
    this.draftGroups.set([...draft, group]);
    this.selectedKey.set(group.key);
    return section;
  }

  addNavigationSection(group: DraftGroup): DraftSection | null {
    if (!this.isEditing() || this.isSaving()) return null;
    const section: DraftSection = { key: this.createDraftKey(), title: '', links: [] };
    group.sections.push(section);
    return section;
  }

  removeNavigationSection(group: DraftGroup, index: number): DraftSection | null {
    if (!this.isEditing() || this.isSaving()) return null;
    const [section] = group.sections.splice(index, 1);
    return section ?? null;
  }

  addNavigationLink(section: DraftSection): DraftLink | null {
    if (!this.isEditing() || this.isSaving()) return null;
    const link: DraftLink = { key: this.createDraftKey(), label: '', path: '' };
    section.links.push(link);
    return link;
  }

  removeNavigationLink(section: DraftSection, index: number): DraftLink | null {
    if (!this.isEditing() || this.isSaving()) return null;
    const [link] = section.links.splice(index, 1);
    return link ?? null;
  }

  clearNavigationDraft(): void {
    this.draftGroups.set(null);
  }

  private applyNavigationCatalog(systems: ManagedSystem[], groups: NavGroupRecord[]): void {
    const previousApp = this.selectedNavigationGroup()?.app ?? '';
    this.systems = systems;
    this.savedGroups = groups.map((group) => ({
      key: this.createDraftKey(),
      label: group.label,
      app: group.app ?? '',
      sections: group.sections.map((section) => ({
        key: this.createDraftKey(),
        title: section.title,
        links: section.links.map((link) => ({
          key: this.createDraftKey(),
          label: link.label,
          path: link.path,
        })),
      })),
    }));
    this.systemOptions.set(systems.map(({ repo, name }) => ({ value: repo, label: name })));
    const match = previousApp
      ? this.savedGroups.find((group) => group.app === previousApp)
      : undefined;
    this.selectedKey.set(match?.key ?? this.savedGroups[0]?.key ?? null);
    this.isReady.set(true);
  }

  private buildNavigationPayload(): NavGroupRecord[] {
    return this.groups.map((group) => ({
      label: this.navigationSystemName(group.app),
      app: group.app || null,
      sections: group.sections.map((section) => ({
        title: section.title.trim(),
        links: section.links.map((link) => ({
          label: link.label.trim(),
          app: group.app || null,
          path: link.path.trim(),
        })),
      })),
    }));
  }

  private cloneDraftGroup(group: DraftGroup): DraftGroup {
    return {
      ...group,
      sections: group.sections.map((section) => ({
        ...section,
        links: section.links.map((link) => ({ ...link })),
      })),
    };
  }

  private createDraftKey(): number {
    this.nextDraftKey += 1;
    return this.nextDraftKey;
  }
}
