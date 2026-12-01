import React, { useState } from "react";
import { Plus, Trash2, Check, Edit3 } from "lucide-react";
import { CareRoutineTask, ClientProfile, RoutineCategory } from "./types";

interface CarePlanEditorProps {
  clients: ClientProfile[];
  onUpdateClientTasks: (clientId: string, tasks: CareRoutineTask[]) => void;
}

const ROUTINE_CATEGORIES: RoutineCategory[] = [
  "Personal Hygiene",
  "Meal Prep",
  "Companionship",
  "Light Housekeeping",
  "Mobility Support",
  "Medication Reminder",
  "Errands",
];

export default function CarePlanEditor({
  clients,
  onUpdateClientTasks,
}: CarePlanEditorProps) {
  const [selectedClientId, setSelectedClientId] = useState(clients[0]?.id || "");
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState<RoutineCategory>("Companionship");
  const [newWindow, setNewWindow] = useState("10:30 AM");
  const [newNotes, setNewNotes] = useState("");
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [savedBanner, setSavedBanner] = useState("");

  const activeClient = clients.find((c) => c.id === selectedClientId) || clients[0];

  const notifySaved = (msg: string) => {
    setSavedBanner(msg);
    setTimeout(() => setSavedBanner(""), 3000);
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeClient || !newTitle.trim()) return;

    const task: CareRoutineTask = {
      id: `task-${Date.now()}`,
      title: newTitle.trim(),
      category: newCategory,
      scheduledWindow: newWindow.trim() || "Flexible",
      notes: newNotes.trim() || undefined,
      completed: false,
    };

    onUpdateClientTasks(activeClient.id, [...activeClient.routineTasks, task]);
    setNewTitle("");
    setNewNotes("");
    notifySaved(`Added "${task.title}" to ${activeClient.preferredName}'s Daily Care Routine.`);
  };

  const handleDeleteTask = (taskId: string) => {
    if (!activeClient) return;
    const next = activeClient.routineTasks.filter((t) => t.id !== taskId);
    onUpdateClientTasks(activeClient.id, next);
    notifySaved(`Removed routine item from ${activeClient.preferredName}'s schedule.`);
  };

  const startEditing = (task: CareRoutineTask) => {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditNotes(task.notes || "");
  };

  const saveEdit = (taskId: string) => {
    if (!activeClient || !editTitle.trim()) return;
    const next = activeClient.routineTasks.map((t) =>
      t.id === taskId ? { ...t, title: editTitle.trim(), notes: editNotes.trim() || undefined } : t
    );
    onUpdateClientTasks(activeClient.id, next);
    setEditingTaskId(null);
    notifySaved("Routine task updated for assigned caregivers.");
  };

  if (!activeClient) return null;

  return (
    <section className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
        <div>
          <h2 className="text-xl font-bold text-slate-900" style={{ fontFamily: "var(--font-display)" }}>
            Client Care Routine Manager
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Customize non-medical Daily Care Routine tasks visible to assigned caregivers.
          </p>
        </div>

        {/* Client Selector */}
        <div className="flex items-center gap-2 overflow-x-auto">
          {clients.map((client) => (
            <button
              key={client.id}
              type="button"
              onClick={() => {
                setSelectedClientId(client.id);
                setEditingTaskId(null);
              }}
              className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeClient.id === client.id
                  ? "bg-[#0F3D4C] text-white"
                  : "bg-[#F6F7F5] text-slate-700 hover:bg-slate-200/70"
              }`}
            >
              {client.preferredName}
            </button>
          ))}
        </div>
      </div>

      {savedBanner && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">
          {savedBanner}
        </div>
      )}

      {/* Client Overview Metadata */}
      <div className="grid sm:grid-cols-3 gap-4 p-4 rounded-2xl bg-[#F6F7F5] text-sm">
        <div>
          <p className="text-xs text-slate-500">Client</p>
          <p className="font-semibold text-slate-900 mt-0.5">{activeClient.name}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Area & Support Level</p>
          <p className="font-medium text-slate-800 mt-0.5">{activeClient.area} · {activeClient.careLevel}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Family Contact</p>
          <p className="font-medium text-slate-800 mt-0.5">{activeClient.emergencyFamilyContact}</p>
        </div>
      </div>

      {/* Existing Tasks */}
      <div className="divide-y divide-slate-100">
        {activeClient.routineTasks.map((task) => (
          <div key={task.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {editingTaskId === task.id ? (
              <div className="flex-1 grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm font-medium text-slate-900"
                  placeholder="Routine title"
                />
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 text-sm text-slate-700"
                  placeholder="Caregiver instruction note"
                />
              </div>
            ) : (
              <div className="flex-1">
                <p className="text-sm sm:text-base font-semibold text-slate-900">{task.title}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {task.category} · {task.scheduledWindow}
                  {task.notes ? ` · ${task.notes}` : ""}
                </p>
              </div>
            )}

            <div className="flex items-center gap-2 shrink-0">
              {editingTaskId === task.id ? (
                <button
                  type="button"
                  onClick={() => saveEdit(task.id)}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#0F3D4C] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check size={14} /> Save
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startEditing(task)}
                  className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 size={14} /> Edit
                </button>
              )}
              <button
                type="button"
                onClick={() => handleDeleteTask(task.id)}
                aria-label={`Remove ${task.title}`}
                className="min-h-[40px] min-w-[40px] px-2.5 py-2 rounded-lg border border-slate-200 text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center cursor-pointer"
              >
                <Trash2 size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add New Routine Task Form */}
      <form onSubmit={handleAddTask} className="pt-5 border-t border-slate-100 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">Add New Daily Routine Task</h3>
        <div className="grid sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Task name (e.g. Evening Tea & Walk)"
            className="min-h-[46px] px-4 rounded-xl bg-[#F6F7F5] border border-slate-200 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F3D4C]"
            required
          />
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as RoutineCategory)}
            className="min-h-[46px] px-3.5 rounded-xl bg-[#F6F7F5] border border-slate-200 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F3D4C]"
          >
            {ROUTINE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={newWindow}
            onChange={(e) => setNewWindow(e.target.value)}
            placeholder="Time window (e.g. 04:30 PM)"
            className="min-h-[46px] px-4 rounded-xl bg-[#F6F7F5] border border-slate-200 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F3D4C]"
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={newNotes}
            onChange={(e) => setNewNotes(e.target.value)}
            placeholder="Helpful caregiver guidance (optional)"
            className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#F6F7F5] border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F3D4C]"
          />
          <button
            type="submit"
            className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#0F3D4C] hover:bg-[#0B2E3C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus size={16} /> Add Routine Task
          </button>
        </div>
      </form>
    </section>
  );
}
