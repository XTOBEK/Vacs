import React, { useEffect, useState } from "react";
import { LogOut, RotateCcw } from "lucide-react";
import { Link } from "react-router-dom";
import LoginScreen from "../../components/staff/LoginScreen";
import CaregiverDashboard from "../../components/staff/CaregiverDashboard";
import SupervisorDashboard from "../../components/staff/SupervisorDashboard";
import {
  INITIAL_CLIENTS,
  INITIAL_CONCERNS,
  INITIAL_SHIFT_LOGS,
  INITIAL_SHIFTS,
  INITIAL_SUPERVISORY_CHECKINS,
  STAFF_ACCOUNTS,
} from "../../components/staff/mockData";
import {
  CareRoutineTask,
  ClientProfile,
  ConcernFlag,
  ShiftLogEntry,
  StaffRole,
  StaffShift,
  SupervisoryCheckIn,
} from "../../components/staff/types";

const STORAGE_KEY = "vacs_staff_interface_state_v1";

interface PersistedState {
  isAuthenticated: boolean;
  role: StaffRole;
  clients: ClientProfile[];
  shifts: StaffShift[];
  shiftLogs: ShiftLogEntry[];
  concerns: ConcernFlag[];
  checkIns: SupervisoryCheckIn[];
}

function getDefaultState(): PersistedState {
  return {
    isAuthenticated: false,
    role: "CAREGIVER",
    clients: INITIAL_CLIENTS,
    shifts: INITIAL_SHIFTS,
    shiftLogs: INITIAL_SHIFT_LOGS,
    concerns: INITIAL_CONCERNS,
    checkIns: INITIAL_SUPERVISORY_CHECKINS,
  };
}

export default function StaffPortalPage({ defaultAuthenticated = false }: { defaultAuthenticated?: boolean }) {
  const [state, setState] = useState<PersistedState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...getDefaultState(),
          ...parsed,
          isAuthenticated: defaultAuthenticated ? true : Boolean(parsed.isAuthenticated),
        };
      }
    } catch (err) {
      console.warn("Could not restore staff state:", err);
    }
    return {
      ...getDefaultState(),
      isAuthenticated: defaultAuthenticated,
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.warn("Could not save staff state:", err);
    }
  }, [state]);

  const handleLoginSuccess = (role: StaffRole) => {
    setState((prev) => ({
      ...prev,
      isAuthenticated: true,
      role,
    }));
  };

  const handleSwitchRole = (role: StaffRole) => {
    setState((prev) => ({ ...prev, role }));
  };

  const handleSignOut = () => {
    setState((prev) => ({ ...prev, isAuthenticated: false }));
  };

  const handleResetDemo = () => {
    const fresh = { ...getDefaultState(), isAuthenticated: true, role: state.role };
    setState(fresh);
  };

  const handleToggleTask = (clientId: string, taskId: string) => {
    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setState((prev) => ({
      ...prev,
      clients: prev.clients.map((client) => {
        if (client.id !== clientId) return client;
        return {
          ...client,
          routineTasks: client.routineTasks.map((task) => {
            if (task.id !== taskId) return task;
            const nextCompleted = !task.completed;
            return {
              ...task,
              completed: nextCompleted,
              completedAt: nextCompleted ? nowTime : undefined,
            };
          }),
        };
      }),
    }));
  };

  const handleUpdateClientTasks = (clientId: string, tasks: CareRoutineTask[]) => {
    setState((prev) => ({
      ...prev,
      clients: prev.clients.map((client) =>
        client.id === clientId ? { ...client, routineTasks: tasks } : client
      ),
    }));
  };

  const handleClockToggle = (shiftId: string, action: "CLOCK_IN" | "CLOCK_OUT") => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      shifts: prev.shifts.map((shift) => {
        if (shift.id !== shiftId) return shift;
        if (action === "CLOCK_IN") {
          return {
            ...shift,
            status: "ACTIVE",
            clockInAt: nowIso,
            clockOutAt: undefined,
          };
        }
        return {
          ...shift,
          status: "COMPLETED",
          clockOutAt: nowIso,
        };
      }),
    }));
  };

  const handleSubmitShiftLog = (
    entry: Omit<ShiftLogEntry, "id" | "submittedAt" | "status">
  ) => {
    const nowLabel = `Today · ${new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
    const newLog: ShiftLogEntry = {
      ...entry,
      id: `log-${Date.now()}`,
      submittedAt: nowLabel,
      status: "PENDING_REVIEW",
    };
    setState((prev) => ({
      ...prev,
      shiftLogs: [newLog, ...prev.shiftLogs],
    }));
  };

  const handleFlagConcern = (
    flag: Omit<ConcernFlag, "id" | "createdAt" | "status">
  ) => {
    const nowLabel = `Today · ${new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
    const newFlag: ConcernFlag = {
      ...flag,
      id: `flag-${Date.now()}`,
      createdAt: nowLabel,
      status: "NEEDS_ATTENTION",
    };
    setState((prev) => ({
      ...prev,
      concerns: [newFlag, ...prev.concerns],
    }));
  };

  const handleAcknowledgeConcern = (flagId: string, note: string) => {
    const nowLabel = `Today · ${new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
    setState((prev) => ({
      ...prev,
      concerns: prev.concerns.map((flag) =>
        flag.id === flagId
          ? {
              ...flag,
              status: "ACKNOWLEDGED",
              supervisorNote: note,
              acknowledgedBy: STAFF_ACCOUNTS.RN_SUPERVISOR.fullName,
              acknowledgedAt: nowLabel,
            }
          : flag
      ),
    }));
  };

  const handleReviewShiftLog = (logId: string, note: string) => {
    const nowLabel = `Today · ${new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    })}`;
    setState((prev) => ({
      ...prev,
      shiftLogs: prev.shiftLogs.map((log) =>
        log.id === logId
          ? {
              ...log,
              status: "REVIEWED",
              supervisorNote: note,
              reviewedBy: STAFF_ACCOUNTS.RN_SUPERVISOR.fullName,
              reviewedAt: nowLabel,
            }
          : log
      ),
    }));
  };

  const handleAddCheckIn = (
    entry: Omit<SupervisoryCheckIn, "id" | "createdAt" | "supervisorName">
  ) => {
    const nowLabel = new Date().toLocaleString([], {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    const newEntry: SupervisoryCheckIn = {
      ...entry,
      id: `qa-${Date.now()}`,
      supervisorName: STAFF_ACCOUNTS.RN_SUPERVISOR.fullName,
      createdAt: nowLabel,
    };
    setState((prev) => ({
      ...prev,
      checkIns: [newEntry, ...prev.checkIns],
    }));
  };

  if (!state.isAuthenticated) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  const currentAccount = STAFF_ACCOUNTS[state.role];

  return (
    <div className="min-h-screen bg-[#F6F7F5] text-slate-900 font-sans">
      {/* Compact Top Bar with Demo Role Switcher */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 h-14 sm:h-16">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <Link
            to="/"
            className="text-base sm:text-lg font-bold tracking-tight text-[#0F3D4C] whitespace-nowrap shrink-0"
            style={{ fontFamily: "var(--font-display)" }}
          >
            VACS Staff
          </Link>

          {/* Quick Demo-Role Switcher */}
          <div className="flex items-center gap-1 p-1 bg-[#F6F7F5] rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={() => handleSwitchRole("CAREGIVER")}
              className={`min-h-[36px] px-2.5 sm:px-3.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                state.role === "CAREGIVER"
                  ? "bg-[#0F3D4C] text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Caregiver
            </button>
            <button
              type="button"
              onClick={() => handleSwitchRole("RN_SUPERVISOR")}
              className={`min-h-[36px] px-2.5 sm:px-3.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                state.role === "RN_SUPERVISOR"
                  ? "bg-[#0F3D4C] text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              RN Supervisor
            </button>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleResetDemo}
              title="Reset sample shift data"
              aria-label="Reset sample data"
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-[#F6F7F5] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <RotateCcw size={16} />
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <LogOut size={14} />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {state.role === "CAREGIVER" ? (
        <CaregiverDashboard
          account={currentAccount}
          clients={state.clients}
          shifts={state.shifts}
          shiftLogs={state.shiftLogs}
          onToggleTask={handleToggleTask}
          onClockToggle={handleClockToggle}
          onSubmitShiftLog={handleSubmitShiftLog}
          onFlagConcern={handleFlagConcern}
        />
      ) : (
        <SupervisorDashboard
          account={currentAccount}
          clients={state.clients}
          shifts={state.shifts}
          shiftLogs={state.shiftLogs}
          concerns={state.concerns}
          checkIns={state.checkIns}
          onUpdateClientTasks={handleUpdateClientTasks}
          onAcknowledgeConcern={handleAcknowledgeConcern}
          onReviewShiftLog={handleReviewShiftLog}
          onAddCheckIn={handleAddCheckIn}
        />
      )}
    </div>
  );
}
