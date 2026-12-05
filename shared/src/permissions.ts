import type { Role } from "./enums.js";

/**
 * Every permission the API checks. "own" permissions grant access limited to the
 * user's own records; the service applies that record-level rule.
 */
export const PERMISSIONS = [
  "dashboard:read",
  "reports:financial",
  "reports:operational",
  "customers:read",
  "customers:write",
  "daily-entries:read",
  "daily-entries:write",
  "deliveries:read",
  "deliveries:write",
  "deliveries:own",
  "bills:read",
  "bills:write",
  "bills:cancel",
  "messages:read",
  "messages:write",
  "payments:read",
  "payments:write",
  "payments:own",
  "payments:reverse",
  "cows:read",
  "cows:write",
  "milk-records:read",
  "milk-records:write",
  "milk-records:own",
  "cow-health:read",
  "cow-health:write",
  "cow-feed:read",
  "cow-feed:write",
  "daily-stock:read",
  "daily-stock:write",
  "employees:read",
  "employees:read-basic",
  "employees:write",
  "attendance:read",
  "attendance:write",
  "employee-payments:read",
  "employee-payments:write",
  "expenses:read",
  "expenses:write",
  "users:manage",
  "audit-logs:read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const OWNER_ONLY: ReadonlySet<Permission> = new Set<Permission>(["users:manage", "audit-logs:read"]);

/** Default role matrix (build prompt section 4.6). Changes are recorded in docs/DECISIONS.md. */
export const ROLE_PERMISSIONS: Readonly<Record<Role, readonly Permission[]>> = {
  owner: PERMISSIONS,
  manager: PERMISSIONS.filter((p) => !OWNER_ONLY.has(p) && p !== "employee-payments:write"),
  accountant: [
    "dashboard:read", "reports:financial",
    "customers:read", "daily-entries:read", "deliveries:read",
    "bills:read", "bills:write", "messages:read", "messages:write",
    "payments:read", "payments:write", "payments:reverse",
    "cows:read", "milk-records:read", "cow-health:read", "cow-feed:read", "daily-stock:read",
    "employees:read", "attendance:read",
    "employee-payments:read", "employee-payments:write",
    "expenses:read", "expenses:write",
  ],
  supervisor: [
    "dashboard:read", "reports:operational",
    "customers:read",
    "daily-entries:read", "daily-entries:write",
    "deliveries:read", "deliveries:write",
    "cows:read", "cows:write",
    "milk-records:read", "milk-records:write",
    "cow-health:read",
    "cow-feed:read", "cow-feed:write",
    "daily-stock:read", "daily-stock:write",
    "employees:read-basic",
    "attendance:read", "attendance:write",
  ],
  milker: ["cows:read", "milk-records:own"],
  delivery_boy: ["deliveries:own", "payments:own"],
  vet: ["cows:read", "cow-health:read", "cow-health:write"],
  helper: [],
};

export function permissionsForRole(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function roleHasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export const ROLE_LABELS: Readonly<Record<Role, string>> = {
  owner: "Owner",
  manager: "Manager",
  accountant: "Accountant",
  supervisor: "Supervisor",
  milker: "Milker",
  delivery_boy: "Delivery boy",
  helper: "Helper",
  vet: "Vet",
};
