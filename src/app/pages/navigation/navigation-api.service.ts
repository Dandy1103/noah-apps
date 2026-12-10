import { inject, Injectable } from '@angular/core';
import {
  AppsCatalogApiService,
  type AppCatalog,
  type NavGroupRecord,
} from '../../core/apps-catalog-api.service';

export interface NavigationCatalogSuccess {
  ok: true;
  catalog: AppCatalog;
}

export interface NavigationCatalogFailure {
  ok: false;
  aborted: boolean;
  message: string;
}

export type NavigationCatalogResult = NavigationCatalogSuccess | NavigationCatalogFailure;

@Injectable({ providedIn: 'root' })
export class NavigationApiService {
  private readonly appsCatalogApi = inject(AppsCatalogApiService);

  loadNavigationCatalog(signal?: AbortSignal): Promise<NavigationCatalogResult> {
    return this.runCatalogRequest(() => this.appsCatalogApi.loadManagedCatalog(signal), signal);
  }

  saveNavigationGroups(
    groups: NavGroupRecord[],
    signal?: AbortSignal,
  ): Promise<NavigationCatalogResult> {
    return this.runCatalogRequest(() => this.appsCatalogApi.saveNavigationGroups(groups, signal), signal);
  }

  private async runCatalogRequest(
    request: () => Promise<AppCatalog>,
    signal?: AbortSignal,
  ): Promise<NavigationCatalogResult> {
    if (signal?.aborted) {
      return { ok: false, aborted: true, message: '已取消。' };
    }

    try {
      const catalog = await request();
      return { ok: true, catalog };
    } catch (error) {
      if (signal?.aborted) {
        return { ok: false, aborted: true, message: '已取消。' };
      }

      return {
        ok: false,
        aborted: false,
        message: (error instanceof Error && error.message.trim()) || '請稍後再試。',
      };
    }
  }
}
