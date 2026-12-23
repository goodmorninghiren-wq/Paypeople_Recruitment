// OpenRecruitOS SaaS — Granular Role-Based Access Control (enforced on backend APIs)

export type Role =
  | "SUPER_ADMIN"
  | "ORG_ADMIN"
  | "HR_ADMIN"
  | "RECRUITMENT_MANAGER"
  | "RECRUITER"
  | "INTERVIEWER";

export type Permission =
  | "view"
  | "create"
  | "edit"
  | "delete"
  | "approve"
  | "export"
  | "download"
  | "transfer_employee"
  | "view_confidential"
  | "manage_users"
  | "manage_settings"
  | "manage_integrations";

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  SUPER_ADMIN: [
    "view", "create", "edit", "delete", "approve", "export", "download",
    "transfer_employee", "view_confidential", "manage_users", "manage_settings", "manage_integrations",
  ],
  ORG_ADMIN: [
    "view", "create", "edit", "delete", "approve", "export", "download",
    "transfer_employee", "view_confidential", "manage_users", "manage_settings", "manage_integrations",
  ],
  HR_ADMIN: [
    "view", "create", "edit", "delete", "approve", "export", "download",
    "transfer_employee", "view_confidential",
  ],
  RECRUITMENT_MANAGER: [
    "view", "create", "edit", "delete", "approve", "export", "download",
    "view_confidential",
  ],
  RECRUITER: [
    "view", "create", "edit", "export", "download",
  ],
  INTERVIEWER: [
    "view",
  ],
};

export function hasPermission(role: string | undefined, perm: Permission): boolean {
  if (!role) return false;
  const list = ROLE_PERMISSIONS[role as Role];
  return list ? list.includes(perm) : false;
}

export function getPermissionsForRole(role: string | undefined): Permission[] {
  if (!role) return [];
  return ROLE_PERMISSIONS[role as Role] ?? [];
}

export function isValidRole(role: string): role is Role {
  return role in ROLE_PERMISSIONS;
}
