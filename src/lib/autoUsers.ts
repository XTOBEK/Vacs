export const AUTO_USERS: Record<string, any> = {
  "princewill.iwuoha@gmail.com": {
    role: "ADMIN",
    fullName: "Princewill Iwuoha (Super Admin)",
    status: "active",
    verificationStatus: "VERIFIED",
    branchId: "global"
  },
  "coordinator@vacs.test": {
    role: "ADMIN",
    fullName: "Admin Coordinator (Test)",
    status: "active",
    verificationStatus: "VERIFIED",
    branchId: "owerri"
  },
  "caregiver@vacs.test": {
    role: "CAREGIVER",
    fullName: "Standard Caregiver (Test)",
    status: "active",
    shiftStatus: "IDLE",
    verificationStatus: "VERIFIED",
    compliance_strikes: 0,
    branchId: "owerri"
  },
  "rn@vacs.test": {
    role: "RN",
    fullName: "Specialized RN (Test)",
    status: "active",
    licenseNumber: "RN-TEST-2026",
    verificationStatus: "VERIFIED",
    branchId: "owerri"
  },
  "client@vacs.test": {
    role: "CLIENT",
    fullName: "Patient Olumide (Test)",
    status: "active",
    verificationStatus: "VERIFIED",
    branchId: "owerri"
  },
  "family@vacs.test": {
    role: "CLIENT",
    fullName: "Family Member (Test)",
    status: "active",
    patientId: "VAC-CL-101",
    branchId: "owerri"
  }
};

export const USERNAME_ALIASES: Record<string, string> = {
  "princewill.iwuoha": "princewill.iwuoha@gmail.com",
  "amaka.okafor": "caregiver@vacs.test",
  "caregiver": "caregiver@vacs.test",
  "rn.chidinma": "rn@vacs.test",
  "rn": "rn@vacs.test",
  "coordinator": "coordinator@vacs.test",
  "client": "client@vacs.test",
  "family": "family@vacs.test"
};

export function normalizeLoginIdentifier(raw: string): string {
  const clean = raw.toLowerCase().replace(/\s+/g, "");
  return USERNAME_ALIASES[clean] || clean;
}

export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

