export type StaffRole = "CAREGIVER" | "RN_SUPERVISOR";

export type ShiftStatus = "ACTIVE" | "UPCOMING" | "COMPLETED" | "NEEDS_ATTENTION";

export type WellnessRating = "Good" | "Fair" | "Low";

export type RoutineCategory =
  | "Personal Hygiene"
  | "Meal Prep"
  | "Companionship"
  | "Light Housekeeping"
  | "Mobility Support"
  | "Medication Reminder"
  | "Errands";

export interface CareRoutineTask {
  id: string;
  title: string;
  category: RoutineCategory;
  scheduledWindow: string;
  notes?: string;
  completed: boolean;
  completedAt?: string;
}

export interface ClientProfile {
  id: string;
  name: string;
  preferredName: string;
  area: string;
  address: string;
  careLevel: string;
  emergencyFamilyContact: string;
  routineTasks: CareRoutineTask[];
}

export interface StaffShift {
  id: string;
  clientId: string;
  clientName: string;
  area: string;
  address: string;
  dateLabel: string;
  scheduledTime: string;
  durationHours: number;
  careLevel: string;
  status: ShiftStatus;
  caregiverId: string;
  caregiverName: string;
  clockInAt?: string;
  clockOutAt?: string;
}

export interface ShiftLogEntry {
  id: string;
  shiftId: string;
  clientId: string;
  clientName: string;
  area: string;
  caregiverId: string;
  caregiverName: string;
  submittedAt: string;
  mood: WellnessRating;
  appetite: WellnessRating;
  observations: string;
  tasksCompletedCount: number;
  tasksTotalCount: number;
  status: "PENDING_REVIEW" | "REVIEWED";
  supervisorNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface ConcernFlag {
  id: string;
  clientId: string;
  clientName: string;
  area: string;
  caregiverName: string;
  category: "Energy & Mood" | "Appetite & Hydration" | "Home Safety" | "Supply Need" | "Schedule Change";
  urgency: "Routine Check" | "Prompt Follow-Up";
  message: string;
  createdAt: string;
  status: "NEEDS_ATTENTION" | "ACKNOWLEDGED";
  supervisorNote?: string;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
}

export interface SupervisoryCheckIn {
  id: string;
  clientId: string;
  clientName: string;
  caregiverName: string;
  visitDate: string;
  homeEnvironmentRating: "Excellent" | "Good" | "Needs Tidying Support";
  caregiverFeedback: string;
  routineAlignmentNotes: string;
  supervisorName: string;
  createdAt: string;
}

export interface StaffComplianceItem {
  id: string;
  label: string;
  detail: string;
  completed: boolean;
  verifiedDate: string;
}

export interface StaffAccount {
  id: string;
  username: string;
  fullName: string;
  role: StaffRole;
  title: string;
  branchArea: string;
  verified: boolean;
  complianceItems: StaffComplianceItem[];
}
