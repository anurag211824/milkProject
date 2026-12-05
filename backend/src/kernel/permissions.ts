import { permissionsForRole, type AuthUser, type Permission, type Role } from "@milk/shared";

export { PERMISSIONS, ROLE_PERMISSIONS, type Permission } from "@milk/shared";

/** Route access rule: one permission, any of several, or just "signed in". */
export type Access = Permission | readonly Permission[] | "authenticated";

export function permissionsOf(role: Role): Permission[] {
  return [...permissionsForRole(role)];
}

export function hasPermission(user: Pick<AuthUser, "permissions">, permission: Permission): boolean {
  return user.permissions.includes(permission);
}

export function hasAnyPermission(user: Pick<AuthUser, "permissions">, permissions: readonly Permission[]): boolean {
  return permissions.some((permission) => user.permissions.includes(permission));
}

/** True when the user can see every record (not only their own) for a module. */
export function canAccessAll(user: Pick<AuthUser, "permissions">, ...permissions: Permission[]): boolean {
  return hasAnyPermission(user, permissions);
}

export function accessList(access: Access): readonly Permission[] | null {
  if (access === "authenticated") return null;
  return typeof access === "string" ? [access] : access;
}
