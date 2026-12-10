import { inject, Injectable } from '@angular/core';
import {
  AppsCatalogApiService,
  type AppPermissions,
} from '../../core/apps-catalog-api.service';
import type { AccountPermissionUpdate } from './permissions.model';

export interface PermissionsLoadSuccess {
  ok: true;
  permissions: AppPermissions;
}

export interface PermissionsLoadFailure {
  ok: false;
  aborted: boolean;
  message: string;
}

export type PermissionsLoadResult = PermissionsLoadSuccess | PermissionsLoadFailure;

@Injectable({ providedIn: 'root' })
export class PermissionsApiService {
  private readonly appsCatalogApi = inject(AppsCatalogApiService);

  loadAccountPermissions(signal?: AbortSignal): Promise<PermissionsLoadResult> {
    return this.runPermissionsRequest(() => this.appsCatalogApi.loadAccountPermissions(signal), signal);
  }

  saveAccountPermissions(
    accounts: AccountPermissionUpdate[],
    signal?: AbortSignal,
  ): Promise<PermissionsLoadResult> {
    return this.runPermissionsRequest(
      () => this.appsCatalogApi.saveAccountPermissions(accounts, signal),
      signal,
    );
  }

  private async runPermissionsRequest(
    request: () => Promise<AppPermissions>,
    signal?: AbortSignal,
  ): Promise<PermissionsLoadResult> {
    if (signal?.aborted) {
      return { ok: false, aborted: true, message: '已取消。' };
    }

    try {
      const permissions = await request();
      return { ok: true, permissions };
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
