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
