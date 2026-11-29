import { inject } from '@angular/core';
import { Router, type ResolveFn, type Routes } from '@angular/router';
import { createNoahRemoteRoutes } from '@dandy1103/ui';
import { createSessionCheck } from '@dandy1103/common';
import { AppsSessionService, type AppsPermission } from './apps-session.service';
import { NavigationComponent } from './features/navigation/navigation.component';
import { SystemsComponent } from './features/systems/systems.component';
import { PermissionsComponent } from './features/permissions/permissions.component';

const requireSession = createSessionCheck();

function loadAppsSession(permission: AppsPermission): ResolveFn<void> {
  return () => inject(AppsSessionService).load(permission);
}

const loadAppsManagement = loadAppsSession('apps-management');
const loadPermissionsManagement = loadAppsSession('permissions-manage');

const routes: Routes = [
  { path: '', canActivate: [requireSession], children: [
    { path: '', pathMatch: 'full', redirectTo: 'systems' },
    { path: 'systems', resolve: { session: loadAppsManagement }, component: SystemsComponent },
    { path: 'navigation', resolve: { session: loadAppsManagement }, component: NavigationComponent },
    { path: 'permissions', resolve: { session: loadPermissionsManagement }, component: PermissionsComponent },
    { path: '**', redirectTo: 'systems' },
  ]},
];

export const remoteRoutes = createNoahRemoteRoutes(routes, () => {
  const session = inject(AppsSessionService);
  const router = inject(Router);
  return {
    state: session.state,
    loadingMessage: '正在確認登入狀態…',
    forbiddenMessage: '你的帳號沒有應用管理權限。請聯絡管理員確認。',
    errorMessage: '應用管理載入失敗。',
    signIn: () => { location.assign(session.signInUrl(router.url)); },
    retry: () => { void session.load(); },
  };
});
