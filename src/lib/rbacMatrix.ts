export type MatrixRoleKey =
  | "SUPER_ADMIN"
  | "ADMIN"
  | "HR"
  | "HM"
  | "RN"
  | "CAREGIVER";

export type MatrixPermissionKey =
  | "clients_care"
  | "staff_management"
  | "rn_oversight"
  | "scheduling"
  | "attendance"
  | "finance_wallets"
  | "calculator"
  | "academy"
  | "id_cards"
  | "branding"
  | "rbac_admin"
  | "audit_logs"
  | "delete_records";

export type RbacPermissionMatrix = Record<
  MatrixRoleKey,
  Record<MatrixPermissionKey, boolean>
>;

export const MATRIX_ROLES: Array<{ key: MatrixRoleKey; label: string; short: string; locked?: boolean }> = [
  { key: "SUPER_ADMIN", label: "Super Admin (CEO)", short: "CEO", locked: true },
  { key: "ADMIN", label: "Admin / Coordinator", short: "Admin" },
  { key: "HR", label: "HR & Payroll", short: "HR" },
  { key: "HM", label: "Head of Academy", short: "HM" },
  { key: "RN", label: "Registered Nurse (RN)", short: "RN" },
  { key: "CAREGIVER", label: "Caregiver (PCA)", short: "PCA" },
];

export const MATRIX_PERMISSIONS: Array<{ key: MatrixPermissionKey; label: string; help: string }> = [
  { key: "clients_care", label: "Clients & Care Plans", help: "View and manage family households and care requests" },
  { key: "staff_management", label: "Staff Management & KYC", help: "Review staff profiles, NIN, BVN, CV, and guarantors" },
  { key: "rn_oversight", label: "RN Clinical Oversight", help: "Review daily wellness logs and nurse handovers" },
  { key: "scheduling", label: "Scheduling & Shifts", help: "Assign and adjust caregiver shifts" },
  { key: "attendance", label: "Attendance & Route Map", help: "Track check-ins, check-outs, and trip pings" },
  { key: "finance_wallets", label: "Finance, Payroll & Wallets", help: "Approve transfers, refunds, and caregiver payouts" },
  { key: "calculator", label: "Rate & Split Calculator", help: "Estimate monthly quotes and caregiver margins" },
  { key: "academy", label: "VACS Training Academy", help: "Manage lessons, students, grades, and certificates" },
  { key: "id_cards", label: "ID Cards & Badges", help: "Issue and verify staff and student ID cards" },
  { key: "branding", label: "Website & Branding", help: "Update logo, tagline, website pages, and rate card" },
  { key: "rbac_admin", label: "Roles & Permissions", help: "Change user roles and portal permission rules" },
  { key: "audit_logs", label: "Audit Logs & Safety", help: "Inspect security actions and email delivery history" },
  { key: "delete_records", label: "Delete Staff / User Profiles", help: "Permanently remove staff, HR, HM, or student records" },
];

const ALL_TRUE: Record<MatrixPermissionKey, boolean> = {
  clients_care: true,
  staff_management: true,
  rn_oversight: true,
  scheduling: true,
  attendance: true,
  finance_wallets: true,
  calculator: true,
  academy: true,
  id_cards: true,
  branding: true,
  rbac_admin: true,
  audit_logs: true,
  delete_records: true,
};

export const DEFAULT_RBAC_MATRIX: RbacPermissionMatrix = {
  SUPER_ADMIN: { ...ALL_TRUE },
  ADMIN: {
    clients_care: true,
    staff_management: true,
    rn_oversight: false,
    scheduling: true,
    attendance: true,
    finance_wallets: false,
    calculator: true,
    academy: false,
    id_cards: true,
    branding: false,
    rbac_admin: false,
    audit_logs: false,
    delete_records: false,
  },
  HR: {
    clients_care: false,
    staff_management: true,
    rn_oversight: false,
    scheduling: false,
    attendance: true,
    finance_wallets: true,
    calculator: true,
    academy: false,
    id_cards: true,
    branding: false,
    rbac_admin: false,
    audit_logs: false,
    delete_records: false,
  },
  HM: {
    clients_care: false,
    staff_management: false,
    rn_oversight: false,
    scheduling: false,
    attendance: true,
    finance_wallets: false,
    calculator: false,
    academy: true,
    id_cards: true,
    branding: false,
    rbac_admin: false,
    audit_logs: false,
    delete_records: false,
  },
  RN: {
    clients_care: true,
    staff_management: true,
    rn_oversight: true,
    scheduling: true,
    attendance: true,
    finance_wallets: false,
    calculator: false,
    academy: false,
    id_cards: false,
    branding: false,
    rbac_admin: false,
    audit_logs: false,
    delete_records: false,
  },
  CAREGIVER: {
    clients_care: false,
    staff_management: false,
    rn_oversight: false,
    scheduling: true,
    attendance: true,
    finance_wallets: false,
    calculator: false,
    academy: false,
    id_cards: false,
    branding: false,
    rbac_admin: false,
    audit_logs: false,
    delete_records: false,
  },
};

export function normalizeRbacMatrix(input: any): RbacPermissionMatrix {
  const out = {} as RbacPermissionMatrix;
  for (const role of MATRIX_ROLES) {
    out[role.key] = {} as Record<MatrixPermissionKey, boolean>;
    const rawRole = input?.[role.key] || {};
    for (const perm of MATRIX_PERMISSIONS) {
      if (role.locked) {
        out[role.key][perm.key] = true;
      } else if (typeof rawRole[perm.key] === "boolean") {
        out[role.key][perm.key] = rawRole[perm.key];
      } else {
        out[role.key][perm.key] = DEFAULT_RBAC_MATRIX[role.key][perm.key];
      }
    }
  }
  return out;
}
