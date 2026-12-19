import React, { useState } from "react";
import { Check, Clock } from "lucide-react";
import { CareRoutineTask, RoutineCategory } from "./types";

interface ShiftChecklistProps {
  clientName: string;
  tasks: CareRoutineTask[];
  onToggleTask: (taskId: string) => void;
  disabled?: boolean;
}

const CATEGORIES: ("All" | RoutineCategory)[] = [
  "All",
  "Personal Hygiene",
  "Meal Prep",
  "Companionship",
  "Light Housekeeping",
  "Medication Reminder",
];

export default function ShiftChecklist({
  clientName,
  tasks,
  onToggleTask,
  disabled = false,
}: ShiftChecklistProps) {
  const [selectedCategory, setSelectedCategory] = useState<"All" | RoutineCategory>("All");

  const completedCount = tasks.filter((t) => t.completed).length;
  const visibleTasks =
    selectedCategory === "All"
      ? tasks
      : tasks.filter((t) => t.category === selectedCategory);

  return (
    <section className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-sm p-5 sm:p-7">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
            Daily Care Routine Checklist
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {clientName} · <span className="font-mono tabular-nums font-semibold text-[#212E61]">{completedCount} of {tasks.length}</span> routines completed
          </p>
        </div>

        <div className="w-full sm:w-40">
          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#212E61] transition-[width] duration-150"
              style={{
                width: `${tasks.length ? Math.round((completedCount / tasks.length) * 100) : 0}%`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Category Filter Buttons */}
      <div className="flex items-center gap-1.5 overflow-x-auto py-3.5 no-scrollbar">
        {CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setSelectedCategory(category)}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedCategory === category
                ? "bg-[#212E61] text-white"
                : "bg-[#F7F8FA] text-slate-600 hover:text-slate-900 hover:bg-slate-200/60"
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      {/* Checklist Rows */}
      <div className="divide-y divide-slate-100">
        {visibleTasks.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            No routines listed under {selectedCategory} for this client.
          </div>
        ) : (
          visibleTasks.map((task) => (
            <button
              key={task.id}
              type="button"
              disabled={disabled}
              onClick={() => onToggleTask(task.id)}
              className={`w-full text-left py-4 px-2 sm:px-3 min-h-[60px] flex items-start gap-3.5 rounded-xl transition-colors ${
                disabled
                  ? "opacity-60 cursor-not-allowed"
                  : "hover:bg-[#F7F8FA]/80 active:bg-slate-100 cursor-pointer"
              }`}
            >
              <span
                aria-hidden="true"
                className={`mt-0.5 w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                  task.completed
                    ? "bg-[#212E61] border-[#212E61] text-white"
                    : "bg-white border-slate-300 text-transparent"
                }`}
              >
                <Check size={16} strokeWidth={2.75} />
              </span>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span
                    className={`text-sm sm:text-base font-semibold ${
                      task.completed ? "line-through text-slate-400" : "text-slate-900"
                    }`}
                  >
                    {task.title}
                  </span>

                  <span className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                    {task.completed && task.completedAt ? (
                      <span className="text-emerald-700 font-semibold">Done · {task.completedAt}</span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} /> {task.scheduledWindow}
                      </span>
                    )}
                  </span>
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>{task.category}</span>
                  {task.notes && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-500">{task.notes}</span>
                    </>
                  )}
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </section>
  );
}
