export interface PermissionsOperationSuccess {
  success: true;
}

export interface PermissionsOperationFailure {
  success: false;
  message: string;
}

export type PermissionsOperationResult = PermissionsOperationSuccess | PermissionsOperationFailure;

export interface AccountPermissionUpdate {
  id: string;
  permissions: string[];
  admin?: boolean;
}
