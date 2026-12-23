import React, { useEffect, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Plus,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { auth, db } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { logAudit } from "../../lib/audit";
import {
  AcademyModule,
  AcademyQuestion,
  DEFAULT_ACADEMY_COURSES,
  DEFAULT_ROUTINE_TEMPLATES,
  DEFAULT_SOPS,
  RoutineTemplate,
  SopGuideline,
} from "../../lib/vacsTypes";

interface CmsManagerModuleProps {
  user: any;
}

type CmsTab = "courses" | "sops" | "routines";

export default function CmsManagerModule({ user }: CmsManagerModuleProps) {
  const isSuper =
    user?.isSuper === true ||
    user?.email?.toLowerCase().trim() === "princewill.iwuoha@gmail.com";
  const [activeTab, setActiveTab] = useState<CmsTab>("courses");
  const [courses, setCourses] = useState<AcademyModule[]>([]);
  const [sops, setSops] = useState<SopGuideline[]>(DEFAULT_SOPS);
  const [templates, setTemplates] = useState<RoutineTemplate[]>(DEFAULT_ROUTINE_TEMPLATES);
  const [clients, setClients] = useState<any[]>([]);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [newTaskText, setNewTaskText] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Course editor form
  const [editingCourseId, setEditingCourseId] = useState<string | null>(null);
  const [courseTitle, setCourseTitle] = useState("");
  const [courseCategory, setCourseCategory] = useState("Core Care Standards");
  const [courseDuration, setCourseDuration] = useState("10");
  const [courseSummary, setCourseSummary] = useState("");
  const [courseContent, setCourseContent] = useState("");
  const [coursePublished, setCoursePublished] = useState(true);
  const [q1, setQ1] = useState("");
  const [q1Opts, setQ1Opts] = useState("Option A, Option B, Option C");
  const [q1Ans, setQ1Ans] = useState("Option A");

  // SOP editor
  const [sopTitle, setSopTitle] = useState("");
  const [sopCategory, setSopCategory] = useState("Visit Operations");
  const [sopStepsText, setSopStepsText] = useState("");
  const [editingSopId, setEditingSopId] = useState<string | null>(null);

  // Routine Template editor
  const [tplTitle, setTplTitle] = useState("");
  const [tplLevel, setTplLevel] = useState("Senior Care (SCA)");
  const [tplTasksText, setTplTasksText] = useState("");
  const [editingTplId, setEditingTplId] = useState<string | null>(null);

  useEffect(() => {
    const unsubCourses = onSnapshot(
      collection(db, "exams"),
      (snap) => {
        setCourses(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AcademyModule)));
      },
      () => {}
    );

    const unsubSops = onSnapshot(
      doc(db, "cms", "academy_sops"),
      (snap) => {
        if (snap.exists() && Array.isArray(snap.data()?.items)) {
          setSops(snap.data().items);
        }
      },
      () => {}
    );

    const unsubTpls = onSnapshot(
      doc(db, "cms", "routine_templates"),
      (snap) => {
        if (snap.exists() && Array.isArray(snap.data()?.items)) {
          setTemplates(snap.data().items);
        }
      },
      () => {}
    );

    const unsubClients = onSnapshot(
      collection(db, "clients"),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setClients(list);
        if (list.length > 0 && !selectedClientId) {
          setSelectedClientId(list[0].id);
        }
      },
      () => {}
    );

    return () => {
      unsubCourses();
      unsubSops();
      unsubTpls();
      unsubClients();
    };
  }, []);

  const notify = (type: "ok" | "err", text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4500);
  };

  const handleSeedDefaultCourses = async () => {
    setSaving(true);
    try {
      await Promise.all(
        DEFAULT_ACADEMY_COURSES.map((c) => setDoc(doc(db, "exams", c.id), c))
      );
      notify("ok", "Synced all 5 default VACS Academy modules into live CMS.");
    } catch (err: any) {
      notify("err", err?.message || "Could not seed default courses.");
    } finally {
      setSaving(false);
    }
  };

  const resetCourseForm = () => {
    setEditingCourseId(null);
    setCourseTitle("");
    setCourseCategory("Core Care Standards");
    setCourseDuration("10");
    setCourseSummary("");
    setCourseContent("");
    setCoursePublished(true);
    setQ1("");
    setQ1Opts("Option A, Option B, Option C");
    setQ1Ans("Option A");
  };

  const startEditCourse = (c: AcademyModule) => {
    setEditingCourseId(c.id);
    setCourseTitle(c.title);
    setCourseCategory(c.category || "Core Care Standards");
    setCourseDuration(String(c.durationMins || 10));
    setCourseSummary(c.summary || "");
    setCourseContent(c.content || "");
    setCoursePublished(c.isPublished !== false);
    const firstQ = c.questions?.[0];
    if (firstQ) {
      setQ1(firstQ.q);
      setQ1Opts(firstQ.options.join(", "));
      setQ1Ans(firstQ.correctAnswer);
    }
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseTitle.trim() || !courseContent.trim()) {
      notify("err", "Course title and lesson content are required.");
      return;
    }

    setSaving(true);
    try {
      const courseId =
        editingCourseId ||
        courseTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") ||
        `course-${Date.now()}`;

      const parsedOptions = q1Opts
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const existingCourse = courses.find((c) => c.id === editingCourseId);
      const questions: AcademyQuestion[] = q1.trim()
        ? [
            {
              q: q1.trim(),
              options: parsedOptions.length >= 2 ? parsedOptions : ["Yes", "No"],
              correctAnswer: q1Ans.trim() || parsedOptions[0] || "Yes",
            },
            ...(existingCourse?.questions?.slice(1) || []),
          ]
        : existingCourse?.questions || [
            {
              q: `What is the main focus of ${courseTitle.trim()}?`,
              options: [
                "Safe, respectful non-medical home care",
                "Hospital prescription management",
                "Unsupervised procedures",
              ],
              correctAnswer: "Safe, respectful non-medical home care",
            },
          ];

      const savedStamp = new Date().toISOString();
      const courseDocRef = doc(db, "exams", courseId);
      await setDoc(courseDocRef, {
        id: courseId,
        title: courseTitle.trim(),
        category: courseCategory.trim(),
        durationMins: Number(courseDuration) || 10,
        summary: courseSummary.trim(),
        content: courseContent.trim(),
        passingScore: 66,
        isPublished: coursePublished,
        questions,
        updatedAt: savedStamp,
      });
      const verifyCourse = await getDoc(courseDocRef);
      if (!verifyCourse.exists()) {
        throw new Error("Could not verify Academy module save in database.");
      }

      await logAudit(
        user?.email || auth.currentUser?.email || "cms_editor",
        "CMS_ACADEMY_SAVED",
        `Saved Academy module "${courseTitle.trim()}" (published=${coursePublished})`,
        "global"
      );

      resetCourseForm();
      notify("ok", "Academy module published to live Caregiver Academy.");
    } catch (err: any) {
      notify("err", err?.message || "Failed to save course.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCoursePublish = async (c: AcademyModule) => {
    try {
      await updateDoc(doc(db, "exams", c.id), {
        isPublished: !c.isPublished,
        updatedAt: new Date().toISOString(),
      });
      notify(
        "ok",
        `"${c.title}" is now ${!c.isPublished ? "Published" : "Unpublished"}.`
      );
    } catch (err: any) {
      notify("err", err?.message || "Could not update publish status.");
    }
  };

  const handleDeleteCourse = async (c: AcademyModule) => {
    if (!isSuper) {
      notify("err", "Only Super Admin can delete Academy modules. RN Supervisors can hide/unpublish them.");
      return;
    }
    try {
      await deleteDoc(doc(db, "exams", c.id));
      notify("ok", `Deleted course "${c.title}".`);
    } catch (err: any) {
      notify("err", err?.message || "Could not delete course.");
    }
  };

  const handleSaveSop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sopTitle.trim() || !sopStepsText.trim()) return;
    setSaving(true);
    try {
      const savedStamp = new Date().toISOString();
      const steps = sopStepsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      const nextItem: SopGuideline = {
        id: editingSopId || `sop-${Date.now()}`,
        title: sopTitle.trim(),
        category: sopCategory.trim(),
        steps,
        isPublished: true,
        updatedAt: savedStamp,
      };
      const nextList = editingSopId
        ? sops.map((s) => (s.id === editingSopId ? nextItem : s))
        : [nextItem, ...sops];

      const sopRef = doc(db, "cms", "academy_sops");
      await setDoc(sopRef, {
        items: nextList,
        updatedAt: savedStamp,
      });
      const verifySop = await getDoc(sopRef);
      if (!verifySop.exists()) {
        throw new Error("Could not verify SOP guideline save.");
      }
      setSops(nextList);
      setEditingSopId(null);
      setSopTitle("");
      setSopStepsText("");
      notify("ok", "SOP guideline updated for all Caregivers.");
    } catch (err: any) {
      notify("err", err?.message || "Could not save SOP.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSopPublish = async (id: string) => {
    setSaving(true);
    try {
      const nextList = sops.map((s) =>
        s.id === id ? { ...s, isPublished: !s.isPublished } : s
      );
      await setDoc(doc(db, "cms", "academy_sops"), {
        items: nextList,
        updatedAt: new Date().toISOString(),
      });
      setSops(nextList);
      notify("ok", "SOP visibility updated.");
    } catch (err: any) {
      notify("err", err?.message || "Could not update SOP visibility.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSop = async (id: string) => {
    if (!isSuper) {
      notify("err", "Only Super Admin can delete SOPs. RN Supervisors can hide them.");
      return;
    }
    setSaving(true);
    try {
      const nextList = sops.filter((s) => s.id !== id);
      await setDoc(doc(db, "cms", "academy_sops"), {
        items: nextList,
        updatedAt: new Date().toISOString(),
      });
      setSops(nextList);
      notify("ok", "Deleted SOP guideline.");
    } catch (err: any) {
      notify("err", err?.message || "Could not delete SOP.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplTitle.trim() || !tplTasksText.trim()) return;
    setSaving(true);
    try {
      const savedStamp = new Date().toISOString();
      const tasks = tplTasksText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      const nextItem: RoutineTemplate = {
        id: editingTplId || `tpl-${Date.now()}`,
        title: tplTitle.trim(),
        careLevel: tplLevel,
        tasks,
        isPublished: true,
        updatedAt: savedStamp,
      };
      const nextList = editingTplId
        ? templates.map((t) => (t.id === editingTplId ? nextItem : t))
        : [nextItem, ...templates];

      const tplRef = doc(db, "cms", "routine_templates");
      await setDoc(tplRef, {
        items: nextList,
        updatedAt: savedStamp,
      });
      const verifyTpl = await getDoc(tplRef);
      if (!verifyTpl.exists()) {
        throw new Error("Could not verify routine template save.");
      }
      setTemplates(nextList);
      setEditingTplId(null);
      setTplTitle("");
      setTplTasksText("");
      notify("ok", "Daily care routine template published.");
    } catch (err: any) {
      notify("err", err?.message || "Could not save template.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTplPublish = async (id: string) => {
    setSaving(true);
    try {
      const nextList = templates.map((t) =>
        t.id === id ? { ...t, isPublished: !t.isPublished } : t
      );
      await setDoc(doc(db, "cms", "routine_templates"), {
        items: nextList,
        updatedAt: new Date().toISOString(),
      });
      setTemplates(nextList);
      notify("ok", "Routine template visibility updated.");
    } catch (err: any) {
      notify("err", err?.message || "Could not update routine template.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTpl = async (id: string) => {
    if (!isSuper) {
      notify("err", "Only Super Admin can delete routine templates. RN Supervisors can hide them.");
      return;
    }
    setSaving(true);
    try {
      const nextList = templates.filter((t) => t.id !== id);
      await setDoc(doc(db, "cms", "routine_templates"), {
        items: nextList,
        updatedAt: new Date().toISOString(),
      });
      setTemplates(nextList);
      notify("ok", "Deleted routine template.");
    } catch (err: any) {
      notify("err", err?.message || "Could not delete routine template.");
    } finally {
      setSaving(false);
    }
  };

  const selectedClient = clients.find((c) => c.id === selectedClientId) || clients[0] || null;
  const clientTasks: string[] = Array.isArray(selectedClient?.routineTasks)
    ? selectedClient.routineTasks
    : ["Morning Personal Hygiene Assist", "Meal & Hydration Prep", "Afternoon Companionship Walk"];

  const handleApplyTemplateToClient = async (tpl: RoutineTemplate) => {
    if (!selectedClient) return;
    try {
      await updateDoc(doc(db, "clients", selectedClient.id), {
        routineTasks: tpl.tasks,
        updatedAt: new Date().toISOString(),
        updatedBy: user?.fullName || auth.currentUser?.email || "RN / Admin",
      });
      notify("ok", `Applied "${tpl.title}" to ${selectedClient.fullName}.`);
    } catch (err: any) {
      notify("err", err?.message || "Could not update client routine.");
    }
  };

  const handleAddClientTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || !newTaskText.trim()) return;
    try {
      await updateDoc(doc(db, "clients", selectedClient.id), {
        routineTasks: [...clientTasks, newTaskText.trim()],
        updatedAt: new Date().toISOString(),
        updatedBy: user?.fullName || auth.currentUser?.email || "RN / Admin",
      });
      setNewTaskText("");
      notify("ok", `Added custom activity to ${selectedClient.fullName}.`);
    } catch (err: any) {
      notify("err", err?.message || "Could not update client tasks.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#212E61] uppercase tracking-wider">
            Training &amp; Care Guide Editor (Super Admin &amp; Nurse Supervisors)
          </p>
          <h2 className="text-2xl font-bold text-[#263044] tracking-tight mt-1 break-words">
            Lessons, Guides &amp; Daily Routines
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#F1F5F9] rounded-xl shrink-0">
          {[
            { id: "courses" as const, label: "Lessons & Quizzes", icon: BookOpen },
            { id: "sops" as const, label: "Care Guides", icon: FileText },
            { id: "routines" as const, label: "Daily Routines", icon: ClipboardList },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={cn(
                  "flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer min-h-[44px] whitespace-nowrap",
                  activeTab === t.id
                    ? "bg-[#212E61] text-white"
                    : "text-[#667085] hover:text-[#263044]"
                )}
              >
                <Icon size={15} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div
          className={cn(
            "p-4 rounded-xl border text-sm font-semibold flex items-center gap-2",
            feedback.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 size={18} className="shrink-0" />
          ) : (
            <ShieldAlert size={18} className="shrink-0" />
          )}
          <span className="min-w-0 break-words">{feedback.text}</span>
        </div>
      )}

      {/* TAB 1: ACADEMY COURSES */}
      {activeTab === "courses" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-4 min-w-0">
            <h3 className="text-lg font-bold text-[#263044]">
              {editingCourseId ? "Edit Academy Module" : "Create Academy Module"}
            </h3>
            <form onSubmit={handleSaveCourse} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">
                  Course Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. Safe Client Transfers"
                  value={courseTitle}
                  onChange={(e) => setCourseTitle(e.target.value)}
                  required
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    placeholder="Category"
                    value={courseCategory}
                    onChange={(e) => setCourseCategory(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#667085] mb-1">
                    Duration (mins)
                  </label>
                  <input
                    type="number"
                    placeholder="10"
                    value={courseDuration}
                    onChange={(e) => setCourseDuration(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-mono font-semibold text-[#263044] tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">
                  Short Summary
                </label>
                <input
                  type="text"
                  placeholder="Short 1-line summary"
                  value={courseSummary}
                  onChange={(e) => setCourseSummary(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">
                  Lesson Guidance
                </label>
                <textarea
                  rows={4}
                  placeholder="Lesson guidance for caregivers..."
                  value={courseContent}
                  onChange={(e) => setCourseContent(e.target.value)}
                  required
                  className="w-full p-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044]"
                />
              </div>
              <div className="p-3.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] space-y-2.5">
                <p className="text-xs font-semibold text-[#667085]">
                  Knowledge Check Question #1
                </p>
                <input
                  type="text"
                  placeholder="Quiz question..."
                  value={q1}
                  onChange={(e) => setQ1(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-[#E6EAF0] bg-white text-sm text-[#263044]"
                />
                <input
                  type="text"
                  placeholder="Comma-separated options"
                  value={q1Opts}
                  onChange={(e) => setQ1Opts(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-[#E6EAF0] bg-white text-sm text-[#263044]"
                />
                <input
                  type="text"
                  placeholder="Exact correct option text"
                  value={q1Ans}
                  onChange={(e) => setQ1Ans(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg border border-[#E6EAF0] bg-white text-sm text-[#263044]"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm font-medium text-[#263044] cursor-pointer py-1">
                <input
                  type="checkbox"
                  checked={coursePublished}
                  onChange={(e) => setCoursePublished(e.target.checked)}
                  className="w-4 h-4 accent-[#212E61]"
                />
                <span>Publish immediately to Caregiver Academy</span>
              </label>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <Button
                  type="submit"
                  disabled={saving}
                  className="h-11 px-5 rounded-xl text-sm font-semibold"
                >
                  {editingCourseId ? "Update Course" : "Create & Publish"}
                </Button>
                {editingCourseId && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={resetCourseForm}
                    className="h-11 px-4 rounded-xl text-sm font-semibold"
                  >
                    Cancel Edit
                  </Button>
                )}
              </div>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-4 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-[#263044]">
                Live Academy Catalog ({courses.length})
              </h3>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={saving}
                onClick={handleSeedDefaultCourses}
                className="h-10 rounded-xl text-xs font-semibold"
              >
                Load Default 5 Modules
              </Button>
            </div>

            {courses.length === 0 ? (
              <p className="text-sm text-[#667085] py-8 text-center">
                No custom Firestore courses yet. Caregivers are using the 5 built-in VACS modules. Click &quot;Load Default 5 Modules&quot; to customize them live.
              </p>
            ) : (
              <div className="space-y-3">
                {courses.map((c) => (
                  <div
                    key={c.id}
                    className="p-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#263044] break-words">
                          {c.title}
                        </span>
                        <span
                          className={cn(
                            "text-xs font-semibold px-2.5 py-0.5 rounded-md border",
                            c.isPublished !== false
                              ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                              : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                          )}
                        >
                          {c.isPublished !== false ? "Published" : "Draft"}
                        </span>
                      </div>
                      <p className="text-xs text-[#667085] mt-1 tabular-nums">
                        {c.category} · {c.durationMins || 10} mins
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditCourse(c)}
                        className="w-10 h-10 rounded-xl bg-white border border-[#E6EAF0] text-[#263044] hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                        aria-label={`Edit ${c.title}`}
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleCoursePublish(c)}
                        className="w-10 h-10 rounded-xl bg-white border border-[#E6EAF0] text-[#263044] hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                        aria-label={`Toggle publish ${c.title}`}
                      >
                        {c.isPublished !== false ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                      {isSuper && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCourse(c)}
                          className="w-10 h-10 rounded-xl bg-white border border-[#FECACA] text-[#991B1B] hover:bg-[#FEE2E2] flex items-center justify-center cursor-pointer"
                          aria-label={`Delete ${c.title}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SOP GUIDELINES */}
      {activeTab === "sops" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-4 min-w-0">
            <h3 className="text-lg font-bold text-[#263044]">
              {editingSopId ? "Edit SOP Guideline" : "Add Home Care SOP"}
            </h3>
            <form onSubmit={handleSaveSop} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">
                  SOP Title
                </label>
                <input
                  type="text"
                  placeholder="SOP Title"
                  value={sopTitle}
                  onChange={(e) => setSopTitle(e.target.value)}
                  required
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">
                  Category
                </label>
                <input
                  type="text"
                  placeholder="Category (e.g. Visit Operations)"
                  value={sopCategory}
                  onChange={(e) => setSopCategory(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#667085] mb-1">
                  Steps (One per line)
                </label>
                <textarea
                  rows={5}
                  placeholder="One instruction step per line..."
                  value={sopStepsText}
                  onChange={(e) => setSopStepsText(e.target.value)}
                  required
                  className="w-full p-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044]"
                />
              </div>
              <Button
                type="submit"
                disabled={saving}
                className="h-11 px-5 rounded-xl text-sm font-semibold"
              >
                {editingSopId ? "Update SOP" : "Publish SOP"}
              </Button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-3 min-w-0">
            <h3 className="text-lg font-bold text-[#263044]">
              Published SOP Guidelines ({sops.length})
            </h3>
            {sops.map((s) => (
              <div
                key={s.id}
                className="p-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] flex flex-col sm:flex-row sm:items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#263044] break-words">
                      {s.title}
                    </span>
                    <span
                      className={cn(
                        "text-xs font-semibold px-2.5 py-0.5 rounded-md border",
                        s.isPublished
                          ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                          : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                      )}
                    >
                      {s.isPublished ? "Published" : "Hidden"}
                    </span>
                  </div>
                  <p className="text-xs text-[#667085] mt-1 tabular-nums">
                    {s.category} · {s.steps.length} steps
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSopId(s.id);
                      setSopTitle(s.title);
                      setSopCategory(s.category);
                      setSopStepsText(s.steps.join("\n"));
                    }}
                    className="w-10 h-10 rounded-xl bg-white border border-[#E6EAF0] text-[#263044] flex items-center justify-center cursor-pointer"
                    aria-label={`Edit ${s.title}`}
                  >
                    <Edit3 size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleSopPublish(s.id)}
                    className="w-10 h-10 rounded-xl bg-white border border-[#E6EAF0] text-[#263044] flex items-center justify-center cursor-pointer"
                    aria-label={`Toggle publish ${s.title}`}
                  >
                    {s.isPublished ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                  {isSuper && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSop(s.id)}
                      className="w-10 h-10 rounded-xl bg-white border border-[#FECACA] text-[#991B1B] hover:bg-[#FEE2E2] flex items-center justify-center cursor-pointer"
                      aria-label={`Delete ${s.title}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: DAILY CARE ROUTINE TEMPLATES + CLIENT ROUTINES */}
      {activeTab === "routines" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-5 min-w-0">
            <h3 className="text-lg font-bold text-[#263044]">
              Daily Care Routine Templates
            </h3>
            <form
              onSubmit={handleSaveTemplate}
              className="space-y-3 p-4 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Template Name"
                  value={tplTitle}
                  onChange={(e) => setTplTitle(e.target.value)}
                  required
                  className="h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-white text-sm font-medium text-[#263044]"
                />
                <input
                  type="text"
                  placeholder="Care Level (e.g. Senior Care SCA)"
                  value={tplLevel}
                  onChange={(e) => setTplLevel(e.target.value)}
                  className="h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-white text-sm font-medium text-[#263044]"
                />
              </div>
              <textarea
                rows={4}
                placeholder="One routine activity per line..."
                value={tplTasksText}
                onChange={(e) => setTplTasksText(e.target.value)}
                required
                className="w-full p-3.5 rounded-xl border border-[#E6EAF0] bg-white text-sm text-[#263044]"
              />
              <Button
                type="submit"
                disabled={saving}
                className="h-11 px-5 rounded-xl text-sm font-semibold"
              >
                {editingTplId ? "Update Template" : "Save Routine Template"}
              </Button>
            </form>

            <div className="space-y-2.5">
              {templates.map((t) => (
                <div
                  key={t.id}
                  className="p-4 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#263044] break-words">{t.title}</p>
                      <p className="text-xs text-[#667085] tabular-nums">
                        {t.careLevel} · {t.tasks.length} tasks
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {selectedClient && (
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleApplyTemplateToClient(t)}
                          className="h-10 px-3.5 rounded-xl text-xs font-semibold"
                        >
                          Apply to Client
                        </Button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleTplPublish(t.id)}
                        className="w-10 h-10 rounded-xl bg-white border border-[#E6EAF0] text-[#263044] flex items-center justify-center cursor-pointer"
                        aria-label={`Toggle publish ${t.title}`}
                      >
                        {t.isPublished ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                      {isSuper && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTpl(t.id)}
                          className="w-10 h-10 rounded-xl bg-white border border-[#FECACA] text-[#991B1B] hover:bg-[#FEE2E2] flex items-center justify-center cursor-pointer"
                          aria-label={`Delete ${t.title}`}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Client Care Routine Customizer */}
          <div className="lg:col-span-6 bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-6 space-y-4 min-w-0">
            <div>
              <h3 className="text-lg font-bold text-[#263044]">
                Client Active Daily Routine
              </h3>
              <p className="text-sm text-[#667085]">
                Custom tasks assigned here appear directly in the Caregiver&apos;s Care Log.
              </p>
            </div>

            {clients.length === 0 ? (
              <p className="text-sm text-[#667085] py-8 text-center">
                No managed clients in Firestore yet.
              </p>
            ) : (
              <>
                <select
                  value={selectedClient?.id || ""}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-semibold text-[#263044]"
                >
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.address || c.branchId || "Owerri"})
                    </option>
                  ))}
                </select>

                <form onSubmit={handleAddClientTask} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newTaskText}
                    onChange={(e) => setNewTaskText(e.target.value)}
                    placeholder="Add custom non-medical care task..."
                    className="flex-1 h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044]"
                  />
                  <Button
                    type="submit"
                    className="h-11 px-5 rounded-xl text-sm font-semibold gap-1.5 shrink-0"
                  >
                    <Plus size={15} /> Add
                  </Button>
                </form>

                <div className="space-y-2">
                  {clientTasks.map((task, idx) => (
                    <div
                      key={idx}
                      className="px-3.5 py-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-between gap-2 text-sm font-medium text-[#263044]"
                    >
                      <span className="min-w-0 break-words">{task}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!selectedClient) return;
                          try {
                            const next = clientTasks.filter((_, i) => i !== idx);
                            await updateDoc(doc(db, "clients", selectedClient.id), {
                              routineTasks: next,
                              updatedAt: new Date().toISOString(),
                            });
                            notify("ok", "Removed activity from client routine.");
                          } catch (err: any) {
                            notify("err", err?.message || "Could not remove activity.");
                          }
                        }}
                        className="w-9 h-9 rounded-lg text-[#991B1B] hover:bg-[#FEE2E2] flex items-center justify-center cursor-pointer shrink-0"
                        aria-label={`Remove ${task}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
