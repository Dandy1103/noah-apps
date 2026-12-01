import { inject, Injectable } from '@angular/core';
import {
  AppsCatalogApiService,
  type AppCatalog,
  type ManagedSystem,
} from '../../core/apps-catalog-api.service';

export interface SystemsCatalogSuccess {
  ok: true;
  catalog: AppCatalog;
}

export interface SystemsCatalogFailure {
  ok: false;
  aborted: boolean;
  message: string;
}

export type SystemsCatalogResult = SystemsCatalogSuccess | SystemsCatalogFailure;

@Injectable({ providedIn: 'root' })
export class SystemsApiService {
  private readonly appsCatalogApi = inject(AppsCatalogApiService);

  loadSystemsCatalog(signal?: AbortSignal): Promise<SystemsCatalogResult> {
    return this.runCatalogRequest(() => this.appsCatalogApi.loadManagedCatalog(signal), signal);
  }

  saveManagedSystems(
    systems: ManagedSystem[],
    signal?: AbortSignal,
  ): Promise<SystemsCatalogResult> {
    return this.runCatalogRequest(() => this.appsCatalogApi.saveManagedSystems(systems, signal), signal);
  }

  private async runCatalogRequest(
    request: () => Promise<AppCatalog>,
    signal?: AbortSignal,
  ): Promise<SystemsCatalogResult> {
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
