import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  LogOut,
  Plus,
  RefreshCw,
  Send,
  Star,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import { type User } from "firebase/auth";
import { Link, useSearchParams } from "react-router-dom";
import WorkspaceMeetPanel, { type ConfirmActionSpec, type MeetPrefillSpec } from "./WorkspaceMeetPanel";
import WorkspaceContactsPanel, { type ContactPrefillSpec } from "./WorkspaceContactsPanel";
import { auth } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { safeParseJson } from "../../lib/safeJson";
import {
  FEEDBACK_FORM_TEMPLATES,
  type FeedbackFormTemplateId,
  type GoogleFormResponseRow,
  type GoogleFormSummary,
  type SpreadsheetMeta,
  WorkspaceApiError,
  appendRowsToSheet,
  clearWorkspaceAccessToken,
  createFeedbackSpreadsheet,
  createVacsFeedbackForm,
  extractGoogleFormId,
  extractSpreadsheetId,
  getFormResponses,
  getGoogleForm,
  getSpreadsheetMeta,
  initWorkspaceAuth,
  isSafeGoogleUrl,
  readSheetRange,
  signInGoogleWorkspace,
} from "../../lib/googleWorkspace";

interface SavedWorkspaceLink {
  id: string;
  kind: "FORM" | "SHEET";
  external_id: string;
  title: string;
  url: string;
  created_by: string;
  created_at_iso: string;
}

type PendingConfirmAction = ConfirmActionSpec;

function GoogleSignInButton({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center justify-center gap-3 h-11 px-5 rounded-lg bg-white border border-[#747775] text-[#1f1f1f] text-sm font-medium hover:bg-[#f8f9fa] active:bg-[#f1f3f4] transition-colors cursor-pointer disabled:opacity-60 shadow-xs"
    >
      <svg
        version="1.1"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        className="w-5 h-5 shrink-0 block"
        aria-hidden="true"
      >
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
        <path fill="none" d="M0 0h48v48H0z" />
      </svg>
      <span>{disabled ? "Connecting..." : "Sign in with Google"}</span>
    </button>
  );
}

export default function SuperAdminWorkspaceFeedbackPanel() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [searchParams] = useSearchParams();
  const initialTabParam = String(searchParams.get("tab") || "FORMS").toUpperCase();
  const validTabs = ["FORMS", "SHEETS", "MEET", "CONTACTS"] as const;
  const resolvedInitialTab = (validTabs as readonly string[]).includes(initialTabParam)
    ? (initialTabParam as "FORMS" | "SHEETS" | "MEET" | "CONTACTS")
    : "FORMS";

  const [activeTab, setActiveTab] = useState<"FORMS" | "SHEETS" | "MEET" | "CONTACTS">(resolvedInitialTab);

  useEffect(() => {
    const param = String(searchParams.get("tab") || "").toUpperCase();
    if ((validTabs as readonly string[]).includes(param)) {
      setActiveTab(param as "FORMS" | "SHEETS" | "MEET" | "CONTACTS");
    }
  }, [searchParams]);

  const meetPrefill: MeetPrefillSpec | undefined = useMemo(() => {
    const title = searchParams.get("title") || "";
    const guestEmail = searchParams.get("email") || "";
    const notes = searchParams.get("notes") || "";
    if (!title && !guestEmail && !notes) return undefined;
    return { title, guestEmail, notes };
  }, [searchParams]);

  const contactPrefill: ContactPrefillSpec | undefined = useMemo(() => {
    const fullName = searchParams.get("name") || "";
    const email = searchParams.get("email") || "";
    const phone = searchParams.get("phone") || "";
    const organization = searchParams.get("group") || "";
    const notes = searchParams.get("notes") || "";
    if (!fullName && !email && !phone && !organization && !notes) return undefined;
    return { fullName, email, phone, organization, notes };
  }, [searchParams]);
  const [savedLinks, setSavedLinks] = useState<SavedWorkspaceLink[]>([]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Google Forms state
  const [selectedTemplate, setSelectedTemplate] = useState<FeedbackFormTemplateId>("FAMILY_CARE");
  const [formUrlInput, setFormUrlInput] = useState("");
  const [activeForm, setActiveForm] = useState<GoogleFormSummary | null>(null);
  const [formResponses, setFormResponses] = useState<GoogleFormResponseRow[]>([]);
  const [loadingForm, setLoadingForm] = useState(false);

  // Google Sheets state
  const [newSheetTitle, setNewSheetTitle] = useState("VACS Feedback & Leads");
  const [sheetUrlInput, setSheetUrlInput] = useState("");
  const [activeSheet, setActiveSheet] = useState<SpreadsheetMeta | null>(null);
  const [selectedSheetTab, setSelectedSheetTab] = useState("");
  const [sheetRows, setSheetRows] = useState<string[][]>([]);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [crmExportType, setCrmExportType] = useState<"CLIENT" | "CREATOR_OUTREACH">("CLIENT");

  // Confirmation dialog state (no window.confirm)
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);

  const savedForms = useMemo(
    () => savedLinks.filter((l) => l.kind === "FORM"),
    [savedLinks]
  );
  const savedSheets = useMemo(
    () => savedLinks.filter((l) => l.kind === "SHEET"),
    [savedLinks]
  );

  const getServerHeaders = useCallback(async () => {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }, []);

  const loadSavedLinks = useCallback(async () => {
    try {
      const headers = await getServerHeaders();
      const res = await fetch("/api/superadmin/workspace-links", { headers });
      if (!res.ok) return;
      const data = await safeParseJson(res);
      if (Array.isArray(data.links)) {
        setSavedLinks(data.links);
      }
    } catch {
      // Non-fatal
    }
  }, [getServerHeaders]);

  const persistWorkspaceLink = useCallback(
    async (kind: "FORM" | "SHEET", externalId: string, title: string, url: string) => {
      try {
        const headers = await getServerHeaders();
        const res = await fetch("/api/superadmin/workspace-links", {
          method: "POST",
          headers,
          body: JSON.stringify({ kind, externalId, title, url }),
        });
        if (res.ok) {
          await loadSavedLinks();
        }
      } catch {
        // Non-fatal
      }
    },
    [getServerHeaders, loadSavedLinks]
  );

  const handleRemoveSavedLink = async (linkId: string) => {
    try {
      const headers = await getServerHeaders();
      const res = await fetch(`/api/superadmin/workspace-links/${encodeURIComponent(linkId)}`, {
        method: "DELETE",
        headers,
      });
      if (res.ok) {
        setSavedLinks((prev) => prev.filter((item) => item.id !== linkId));
      }
    } catch {
      setFeedback({ type: "err", text: "Could not remove saved shortcut right now." });
    }
  };

  useEffect(() => {
    const unsubscribe = initWorkspaceAuth(
      (signedInUser, token) => {
        setGoogleUser(signedInUser);
        setAccessToken(token);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        loadSavedLinks();
      },
      () => {
        setGoogleUser(null);
        setAccessToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, [loadSavedLinks]);

  const handleWorkspaceError = useCallback((err: unknown, fallbackMessage: string) => {
    if (err instanceof WorkspaceApiError && err.status === 401) {
      setNeedsAuth(true);
      setAccessToken(null);
      setAuthNotice(err.message);
      setFeedback({ type: "err", text: err.message });
      return;
    }
    const msg = err instanceof Error ? err.message : fallbackMessage;
    setFeedback({ type: "err", text: msg });
  }, []);

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    setFeedback(null);
    try {
      const result = await signInGoogleWorkspace();
      setGoogleUser(result.user);
      setAccessToken(result.accessToken);
      setNeedsAuth(false);
      await loadSavedLinks();
    } catch (err: any) {
      const code = String(err?.code || "");
      if (code === "auth/popup-blocked") {
        setAuthNotice("Pop-up was blocked by your browser. Please allow pop-ups and try again.");
      } else if (code === "auth/account-exists-with-different-credential") {
        setAuthNotice("This email already uses a different sign-in method. Pick another Google account or enable Google sign-in in Firebase.");
      } else {
        setAuthNotice(err?.message || "Could not connect Google Sheets and Forms. Please try again.");
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleDisconnect = () => {
    clearWorkspaceAccessToken();
    setAccessToken(null);
    setNeedsAuth(true);
    setActiveForm(null);
    setFormResponses([]);
    setActiveSheet(null);
    setSheetRows([]);
    setFeedback(null);
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2000);
    } catch {
      setCopiedKey(null);
    }
  };

  const openFormById = useCallback(
    async (rawFormId: string, tokenOverride?: string) => {
      const token = tokenOverride || accessToken;
      if (!token) return;
      const formId = extractGoogleFormId(rawFormId);
      if (!formId) {
        setFeedback({ type: "err", text: "Please paste a valid Google Form link or ID." });
        return;
      }
      setLoadingForm(true);
      setFeedback(null);
      try {
        const [meta, responses] = await Promise.all([
          getGoogleForm(token, formId),
          getFormResponses(token, formId),
        ]);
        setActiveForm(meta);
        setFormResponses(responses);
        await persistWorkspaceLink("FORM", meta.formId, meta.title, meta.responderUri || meta.editUrl);
      } catch (err) {
        handleWorkspaceError(err, "Could not open this Google Form.");
      } finally {
        setLoadingForm(false);
      }
    },
    [accessToken, persistWorkspaceLink]
  );

  const openSheetById = useCallback(
    async (rawSheetId: string, tabOverride?: string, tokenOverride?: string) => {
      const token = tokenOverride || accessToken;
      if (!token) return;
      const sheetId = extractSpreadsheetId(rawSheetId);
      if (!sheetId) {
        setFeedback({ type: "err", text: "Please paste a valid Google Sheet link or ID." });
        return;
      }
      setLoadingSheet(true);
      setFeedback(null);
      try {
        const meta = await getSpreadsheetMeta(token, sheetId);
        const tabToRead =
          tabOverride && meta.sheets.some((s) => s.title === tabOverride)
            ? tabOverride
            : meta.sheets[0]?.title || "";
        setActiveSheet(meta);
        setSelectedSheetTab(tabToRead);
        if (tabToRead) {
          const rows = await readSheetRange(token, meta.spreadsheetId, tabToRead);
          setSheetRows(rows);
        } else {
          setSheetRows([]);
        }
        await persistWorkspaceLink("SHEET", meta.spreadsheetId, meta.title, meta.spreadsheetUrl);
      } catch (err) {
        handleWorkspaceError(err, "Could not open this Google Sheet.");
      } finally {
        setLoadingSheet(false);
      }
    },
    [accessToken, persistWorkspaceLink]
  );

  const confirmCreateForm = () => {
    const tpl = FEEDBACK_FORM_TEMPLATES[selectedTemplate];
    setPendingConfirm({
      title: "Create New Google Form",
      description: `Create "${tpl.title}" inside your connected Google account with ${tpl.questions.length} ready-made questions?`,
      confirmLabel: "Create Form",
      onConfirm: async () => {
        if (!accessToken) return;
        setBusy(true);
        setFeedback(null);
        try {
          const created = await createVacsFeedbackForm(accessToken, selectedTemplate);
          setActiveForm(created);
          setFormResponses([]);
          await persistWorkspaceLink(
            "FORM",
            created.formId,
            created.title,
            created.responderUri || created.editUrl
          );
          setFeedback({
            type: "ok",
            text: `Created "${created.title}". Copy the share link below to start collecting feedback.`,
          });
        } catch (err) {
          handleWorkspaceError(err, "Could not create the Google Form.");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const confirmCreateSheet = () => {
    const title = newSheetTitle.trim() || "VACS Feedback & Leads";
    setPendingConfirm({
      title: "Create New Google Sheet",
      description: `Create a new spreadsheet named "${title}" in your connected Google account?`,
      confirmLabel: "Create Sheet",
      onConfirm: async () => {
        if (!accessToken) return;
        setBusy(true);
        setFeedback(null);
        try {
          const created = await createFeedbackSpreadsheet(accessToken, title);
          setActiveSheet(created);
          const firstTab = created.sheets[0]?.title || "";
          setSelectedSheetTab(firstTab);
          setSheetRows([]);
          await persistWorkspaceLink("SHEET", created.spreadsheetId, created.title, created.spreadsheetUrl);
          setFeedback({
            type: "ok",
            text: `Created spreadsheet "${created.title}". You can now save feedback or CRM leads to it.`,
          });
        } catch (err) {
          handleWorkspaceError(err, "Could not create the Google Sheet.");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const confirmExportResponsesToSheet = () => {
    if (!activeForm || !activeSheet || !selectedSheetTab) {
      setFeedback({
        type: "err",
        text: "Open or create a Google Sheet in the Google Sheets tab first, then come back to save responses.",
      });
      return;
    }
    if (formResponses.length === 0) {
      setFeedback({ type: "err", text: "There are no form responses to save yet." });
      return;
    }
    setPendingConfirm({
      title: "Save Responses to Google Sheet",
      description: `Append ${formResponses.length} response(s) from "${activeForm.title}" into "${activeSheet.title}" (tab: ${selectedSheetTab})?`,
      confirmLabel: "Save to Sheet",
      onConfirm: async () => {
        if (!accessToken) return;
        setBusy(true);
        setFeedback(null);
        try {
          const header = [
            "Submitted At",
            "Response ID",
            ...activeForm.questions.map((q) => q.title),
          ];
          const dataRows = formResponses.map((r) => [
            r.lastSubmittedTime || r.createTime,
            r.responseId,
            ...activeForm.questions.map((q) => r.answersByQuestionId[q.questionId] || ""),
          ]);
          const rowsToWrite = sheetRows.length === 0 ? [header, ...dataRows] : dataRows;
          const result = await appendRowsToSheet(
            accessToken,
            activeSheet.spreadsheetId,
            selectedSheetTab,
            rowsToWrite
          );
          const refreshed = await readSheetRange(
            accessToken,
            activeSheet.spreadsheetId,
            selectedSheetTab
          );
          setSheetRows(refreshed);
          setFeedback({
            type: "ok",
            text: `Saved ${result.updatedRows} row(s) to "${activeSheet.title}".`,
          });
        } catch (err) {
          handleWorkspaceError(err, "Could not save responses to the Google Sheet.");
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const confirmExportCrmToSheet = async () => {
    if (!activeSheet || !selectedSheetTab) {
      setFeedback({ type: "err", text: "Open or create a Google Sheet first." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const headers = await getServerHeaders();
      const res = await fetch(`/api/crm/leads?leadType=${crmExportType}`, { headers });
      const data = await safeParseJson(res);
      if (!res.ok) {
        setFeedback({ type: "err", text: data?.error || "Could not load CRM records for export." });
        return;
      }
      const list: any[] = Array.isArray(data.leads) ? data.leads : [];
      if (list.length === 0) {
        setFeedback({
          type: "err",
          text:
            crmExportType === "CLIENT"
              ? "There are no family client leads to export yet."
              : "There are no creator outreach records to export yet.",
        });
        return;
      }

      setPendingConfirm({
        title: "Save CRM Records to Google Sheet",
        description: `Append ${list.length} ${
          crmExportType === "CLIENT" ? "family client lead" : "creator outreach"
        } record(s) into "${activeSheet.title}" (tab: ${selectedSheetTab})?`,
        confirmLabel: "Append Rows",
        onConfirm: async () => {
          if (!accessToken) return;
          setBusy(true);
          setFeedback(null);
          try {
            const header =
              crmExportType === "CLIENT"
                ? ["ID", "Name", "Stage", "Phone", "Email", "Care Plan", "Branch", "Notes"]
                : ["ID", "Creator", "Batch", "Status", "Campaign Fit", "Phone", "Email", "Notes"];
            const rows = list.map((item) =>
              crmExportType === "CLIENT"
                ? [
                    String(item.id || ""),
                    String(item.fullName || ""),
                    String(item.stage || ""),
                    String(item.phone || ""),
                    String(item.email || ""),
                    String(item.serviceInterest || ""),
                    String(item.branchId || ""),
                    String(item.notes || ""),
                  ]
                : [
                    String(item.id || ""),
                    String(item.fullName || ""),
                    String(item.batchLabel || ""),
                    String(item.outreachStatus || ""),
                    String(item.campaignFit || ""),
                    String(item.phone || ""),
                    String(item.email || ""),
                    String(item.notes || ""),
                  ]
            );
            const rowsToWrite = sheetRows.length === 0 ? [header, ...rows] : rows;
            const resWrite = await appendRowsToSheet(
              accessToken,
              activeSheet.spreadsheetId,
              selectedSheetTab,
              rowsToWrite
            );
            const refreshed = await readSheetRange(
              accessToken,
              activeSheet.spreadsheetId,
              selectedSheetTab
            );
            setSheetRows(refreshed);
            setFeedback({
              type: "ok",
              text: `Saved ${resWrite.updatedRows} CRM row(s) to "${activeSheet.title}".`,
            });
          } catch (err) {
            handleWorkspaceError(err, "Could not append CRM records to Google Sheet.");
          } finally {
            setBusy(false);
          }
        },
      });
    } catch {
      setFeedback({ type: "err", text: "Could not read CRM records right now." });
    } finally {
      setBusy(false);
    }
  };

  const averageRating = useMemo(() => {
    if (!activeForm || formResponses.length === 0) return null;
    const scaleIds = activeForm.questions
      .filter((q) => q.type === "SCALE")
      .map((q) => q.questionId);
    if (scaleIds.length === 0) return null;
    let sum = 0;
    let count = 0;
    for (const r of formResponses) {
      for (const qId of scaleIds) {
        const num = Number(r.answersByQuestionId[qId]);
        if (Number.isFinite(num) && num >= 1 && num <= 5) {
          sum += num;
          count += 1;
        }
      }
    }
    return count > 0 ? (sum / count).toFixed(1) : null;
  }, [activeForm, formResponses]);

  if (isCheckingAuth) {
    return (
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center text-sm text-[#667085]">
        Checking Google connection...
      </div>
    );
  }

  if (needsAuth || !accessToken) {
    return (
      <div className="space-y-6 font-sans text-[#263044]">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EEF6F6] text-[#0F4C5C] border border-[#CFE0E5] text-xs font-semibold">
            <FileSpreadsheet size={13} />
            Google Forms, Sheets, Meet &amp; Contacts
          </span>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight mt-2">
            Forms, Meet &amp; Contacts Hub
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Collect feedback, sync spreadsheets, schedule Google Meet calls, and keep tabs on outreach contacts.
          </p>
        </div>

        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 sm:p-10 max-w-2xl space-y-5">
          <div className="space-y-2">
            <h3 className="text-lg font-bold text-[#212E61]">
              Connect Your Google Tools
            </h3>
            <p className="text-sm text-[#475569] leading-relaxed">
              Sign in with Google to use all four tools in one place. With your permission, this page can:
            </p>
            <ul className="text-sm text-[#475569] space-y-1.5 list-disc pl-5">
              <li>Create Google Forms for family, student, and staff feedback and view live responses.</li>
              <li>Save feedback results and CRM leads into Google Sheets you choose.</li>
              <li>Create instant Google Meet links and schedule calls on your Google Calendar.</li>
              <li>View, save, and update outreach contacts in Google Contacts.</li>
            </ul>
          </div>

          {authNotice && (
            <div className="rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] p-3.5 text-xs font-semibold flex items-start gap-2">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>{authNotice}</span>
            </div>
          )}

          <div className="pt-1 flex flex-wrap items-center gap-3">
            <GoogleSignInButton onClick={handleSignIn} disabled={isSigningIn} />
            <p className="text-xs text-[#667085]">
              Your Google access stays in memory only and clears when you sign out.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] text-xs font-semibold">
            <CheckCircle2 size={13} />
            Connected: {googleUser?.email || "Google Account"}
          </span>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight mt-2">
            Forms, Meet &amp; Contacts Hub
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            Manage Google Forms feedback, Google Sheets sync, Meet call scheduling, and outreach contacts.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Link
            to="/admin/superadmin/crm"
            className="inline-flex items-center h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-white hover:bg-[#F7F8FA] text-xs font-semibold text-[#212E61]"
          >
            CRM &amp; Leads
          </Link>
          <Link
            to="/admin/superadmin/setup"
            className="inline-flex items-center h-10 px-3.5 rounded-xl border border-[#E6EAF0] bg-white hover:bg-[#F7F8FA] text-xs font-semibold text-[#212E61]"
          >
            Setup &amp; Keys
          </Link>
          <Button
            type="button"
            variant="outline"
            onClick={handleDisconnect}
            className="h-10 px-4 rounded-xl text-xs font-semibold gap-2 shrink-0"
          >
            <LogOut size={14} />
            Disconnect Google
          </Button>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="bg-white border border-[#E6EAF0] rounded-2xl p-1.5 inline-flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab("FORMS")}
          className={cn(
            "inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer",
            activeTab === "FORMS"
              ? "bg-[#212E61] text-white"
              : "text-[#475569] hover:bg-[#F7F8FA]"
          )}
        >
          <ClipboardList size={15} />
          <span>Google Forms</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("SHEETS")}
          className={cn(
            "inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer",
            activeTab === "SHEETS"
              ? "bg-[#212E61] text-white"
              : "text-[#475569] hover:bg-[#F7F8FA]"
          )}
        >
          <FileSpreadsheet size={15} />
          <span>Google Sheets</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("MEET")}
          className={cn(
            "inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer",
            activeTab === "MEET"
              ? "bg-[#212E61] text-white"
              : "text-[#475569] hover:bg-[#F7F8FA]"
          )}
        >
          <Video size={15} />
          <span>Meet &amp; Schedule</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("CONTACTS")}
          className={cn(
            "inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer",
            activeTab === "CONTACTS"
              ? "bg-[#212E61] text-white"
              : "text-[#475569] hover:bg-[#F7F8FA]"
          )}
        >
          <Users size={15} />
          <span>Google Contacts</span>
        </button>
      </div>

      {feedback && (
        <div
          className={cn(
            "p-4 rounded-xl border text-sm font-semibold flex items-center justify-between gap-3",
            feedback.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-bold cursor-pointer px-2 py-1"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: GOOGLE FORMS */}
      {activeTab === "FORMS" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-5">
            {/* Create Form Card */}
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-4">
              <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
                <Plus size={18} />
                Create a Feedback Form
              </h3>
              <div className="space-y-2.5">
                {Object.values(FEEDBACK_FORM_TEMPLATES).map((tpl) => {
                  const selected = selectedTemplate === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setSelectedTemplate(tpl.id)}
                      className={cn(
                        "w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer space-y-1",
                        selected
                          ? "bg-[#EEF6F6] border-[#212E61]"
                          : "bg-[#F7F8FA] border-[#E6EAF0] hover:border-[#212E61]/40"
                      )}
                    >
                      <p className="text-sm font-bold text-[#212E61]">{tpl.label}</p>
                      <p className="text-xs text-[#667085]">{tpl.questions.length} ready-made questions</p>
                    </button>
                  );
                })}
              </div>
              <Button
                type="button"
                onClick={confirmCreateForm}
                disabled={busy || loadingForm}
                className="w-full h-11 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-2"
              >
                <Plus size={15} />
                Create Selected Google Form
              </Button>
            </div>

            {/* Open Existing Form */}
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
                <Link2 size={16} />
                Open an Existing Form
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={formUrlInput}
                  onChange={(e) => setFormUrlInput(e.target.value)}
                  placeholder="Paste Google Form link or ID..."
                  className="flex-1 h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={loadingForm || !formUrlInput.trim()}
                  onClick={() => openFormById(formUrlInput)}
                  className="h-10 px-4 rounded-xl text-xs font-semibold shrink-0"
                >
                  Open
                </Button>
              </div>

              {savedForms.length > 0 && (
                <div className="pt-2 space-y-2 border-t border-[#E6EAF0]">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                    Saved Forms
                  </p>
                  {savedForms.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]"
                    >
                      <button
                        type="button"
                        onClick={() => openFormById(item.external_id)}
                        className="text-left text-xs font-semibold text-[#212E61] hover:underline truncate cursor-pointer flex-1"
                      >
                        {item.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSavedLink(item.id)}
                        className="p-1 text-[#667085] hover:text-[#991B1B] cursor-pointer"
                        title="Remove shortcut"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Form Responses Panel */}
          <div className="lg:col-span-7">
            {loadingForm ? (
              <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center text-sm text-[#667085]">
                Loading Google Form and responses...
              </div>
            ) : !activeForm ? (
              <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center space-y-2">
                <ClipboardList size={30} className="mx-auto text-[#212E61]" />
                <p className="text-sm font-bold text-[#212E61]">No Form Open Yet</p>
                <p className="text-xs text-[#667085]">
                  Create a new VACS feedback form on the left or paste a Google Form link to view live responses.
                </p>
              </div>
            ) : (
              <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E6EAF0] pb-4">
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-lg font-bold text-[#212E61]">{activeForm.title}</h3>
                    {activeForm.description && (
                      <p className="text-xs text-[#667085]">{activeForm.description}</p>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => openFormById(activeForm.formId)}
                    className="h-9 px-3 rounded-lg text-xs font-semibold gap-1.5 shrink-0"
                  >
                    <RefreshCw size={13} />
                    Refresh
                  </Button>
                </div>

                {/* KPI row */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] p-3.5">
                    <p className="text-[11px] font-semibold text-[#667085]">Responses</p>
                    <p className="text-2xl font-bold text-[#212E61] tabular-nums">{formResponses.length}</p>
                  </div>
                  <div className="rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] p-3.5">
                    <p className="text-[11px] font-semibold text-[#667085]">Questions</p>
                    <p className="text-2xl font-bold text-[#212E61] tabular-nums">{activeForm.questions.length}</p>
                  </div>
                  <div className="rounded-xl bg-[#EEF6F6] border border-[#CFE0E5] p-3.5 col-span-2 sm:col-span-1">
                    <p className="text-[11px] font-semibold text-[#0F4C5C] flex items-center gap-1">
                      <Star size={12} /> Avg Rating
                    </p>
                    <p className="text-2xl font-bold text-[#212E61] tabular-nums">
                      {averageRating ? `${averageRating} / 5` : "—"}
                    </p>
                  </div>
                </div>

                {/* Share Links */}
                <div className="flex flex-wrap gap-2">
                  {activeForm.responderUri && (
                    <button
                      type="button"
                      onClick={() => handleCopy("responder", activeForm.responderUri)}
                      className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-[#212E61] text-white text-xs font-semibold cursor-pointer"
                    >
                      {copiedKey === "responder" ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedKey === "responder" ? "Link Copied" : "Copy Share Link"}</span>
                    </button>
                  )}
                  {isSafeGoogleUrl(activeForm.responderUri) && (
                    <a
                      href={activeForm.responderUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg border border-[#E6EAF0] text-xs font-semibold text-[#212E61] hover:bg-[#F7F8FA]"
                    >
                      <ExternalLink size={13} />
                      <span>Preview Form</span>
                    </a>
                  )}
                  {isSafeGoogleUrl(activeForm.editUrl) && (
                    <a
                      href={activeForm.editUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg border border-[#E6EAF0] text-xs font-semibold text-[#212E61] hover:bg-[#F7F8FA]"
                    >
                      <ExternalLink size={13} />
                      <span>Edit in Google Forms</span>
                    </a>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy || formResponses.length === 0}
                    onClick={confirmExportResponsesToSheet}
                    className="h-9 px-3.5 rounded-lg text-xs font-semibold gap-1.5"
                  >
                    <Send size={13} />
                    Save Responses to Sheet
                  </Button>
                </div>

                {/* Live Response List */}
                {formResponses.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center space-y-1.5">
                    <p className="text-sm font-semibold text-[#212E61]">No responses yet</p>
                    <p className="text-xs text-[#667085]">
                      Share the form link with families, students, or staff to start collecting real feedback.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                    {formResponses.map((resp) => (
                      <div
                        key={resp.responseId}
                        className="rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap justify-between gap-2 text-[11px] font-semibold text-[#667085]">
                          <span>
                            {resp.lastSubmittedTime
                              ? new Date(resp.lastSubmittedTime).toLocaleString()
                              : "Submitted"}
                          </span>
                          <span className="font-mono">{resp.responseId.slice(0, 12)}</span>
                        </div>
                        <div className="space-y-1.5">
                          {activeForm.questions.map((q) => {
                            const ans = resp.answersByQuestionId[q.questionId];
                            if (!ans) return null;
                            return (
                              <div key={q.questionId} className="text-xs">
                                <p className="font-semibold text-[#212E61]">{q.title}</p>
                                <p className="text-[#475569] mt-0.5">{ans}</p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: GOOGLE SHEETS */}
      {activeTab === "SHEETS" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 space-y-5">
            {/* Create Sheet */}
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
              <h3 className="text-base font-bold text-[#212E61] flex items-center gap-2">
                <Plus size={18} />
                Create a New Google Sheet
              </h3>
              <input
                type="text"
                value={newSheetTitle}
                onChange={(e) => setNewSheetTitle(e.target.value)}
                placeholder="Spreadsheet name..."
                className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm"
              />
              <Button
                type="button"
                onClick={confirmCreateSheet}
                disabled={busy || loadingSheet}
                className="w-full h-11 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-2"
              >
                <FileSpreadsheet size={15} />
                Create Google Sheet
              </Button>
            </div>

            {/* Link Existing Sheet */}
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#212E61] flex items-center gap-2">
                <Link2 size={16} />
                Open an Existing Sheet
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={sheetUrlInput}
                  onChange={(e) => setSheetUrlInput(e.target.value)}
                  placeholder="Paste Google Sheet link or ID..."
                  className="flex-1 h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={loadingSheet || !sheetUrlInput.trim()}
                  onClick={() => openSheetById(sheetUrlInput)}
                  className="h-10 px-4 rounded-xl text-xs font-semibold shrink-0"
                >
                  Open
                </Button>
              </div>

              {savedSheets.length > 0 && (
                <div className="pt-2 space-y-2 border-t border-[#E6EAF0]">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                    Saved Sheets
                  </p>
                  {savedSheets.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0]"
                    >
                      <button
                        type="button"
                        onClick={() => openSheetById(item.external_id)}
                        className="text-left text-xs font-semibold text-[#212E61] hover:underline truncate cursor-pointer flex-1"
                      >
                        {item.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSavedLink(item.id)}
                        className="p-1 text-[#667085] hover:text-[#991B1B] cursor-pointer"
                        title="Remove shortcut"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Export CRM to Sheet */}
            <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#212E61]">
                Save CRM Leads to Open Sheet
              </h3>
              <select
                value={crmExportType}
                onChange={(e) =>
                  setCrmExportType(e.target.value as "CLIENT" | "CREATOR_OUTREACH")
                }
                className="w-full h-10 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-medium"
              >
                <option value="CLIENT">Family Client Pipeline</option>
                <option value="CREATOR_OUTREACH">Creator Outreach Register</option>
              </select>
              <Button
                type="button"
                variant="outline"
                disabled={busy || !activeSheet || !selectedSheetTab}
                onClick={confirmExportCrmToSheet}
                className="w-full h-10 rounded-xl text-xs font-semibold gap-2"
              >
                <Send size={14} />
                Append CRM Records to Sheet
              </Button>
            </div>
          </div>

          {/* Live Sheet Preview */}
          <div className="lg:col-span-7">
            {loadingSheet ? (
              <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center text-sm text-[#667085]">
                Loading Google Sheet...
              </div>
            ) : !activeSheet ? (
              <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center space-y-2">
                <FileSpreadsheet size={30} className="mx-auto text-[#212E61]" />
                <p className="text-sm font-bold text-[#212E61]">No Sheet Open Yet</p>
                <p className="text-xs text-[#667085]">
                  Create a new spreadsheet on the left or paste a Google Sheet link to view and update live rows.
                </p>
              </div>
            ) : (
              <div className="bg-white border border-[#E6EAF0] rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E6EAF0] pb-4">
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-lg font-bold text-[#212E61]">{activeSheet.title}</h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedSheetTab}
                        onChange={(e) => {
                          const nextTab = e.target.value;
                          setSelectedSheetTab(nextTab);
                          openSheetById(activeSheet.spreadsheetId, nextTab);
                        }}
                        className="h-8 px-2.5 rounded-lg border border-[#E6EAF0] bg-[#F7F8FA] text-xs font-semibold"
                      >
                        {activeSheet.sheets.map((s) => (
                          <option key={s.sheetId} value={s.title}>
                            Tab: {s.title}
                          </option>
                        ))}
                      </select>
                      <span className="text-xs text-[#667085] tabular-nums">
                        {sheetRows.length} row(s) shown
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => openSheetById(activeSheet.spreadsheetId, selectedSheetTab)}
                      className="h-9 px-3 rounded-lg text-xs font-semibold gap-1.5"
                    >
                      <RefreshCw size={13} />
                      Refresh
                    </Button>
                    {isSafeGoogleUrl(activeSheet.spreadsheetUrl) && (
                      <a
                        href={activeSheet.spreadsheetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-[#212E61] text-white text-xs font-semibold"
                      >
                        <ExternalLink size={13} />
                        <span>Open in Sheets</span>
                      </a>
                    )}
                  </div>
                </div>

                {sheetRows.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center space-y-1.5">
                    <p className="text-sm font-semibold text-[#212E61]">This tab is empty</p>
                    <p className="text-xs text-[#667085]">
                      Save Google Form responses or append CRM leads to populate this sheet.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-[#E6EAF0] rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#F7F8FA] border-b border-[#E6EAF0]">
                        <tr>
                          {(sheetRows[0] || []).map((cell, idx) => (
                            <th
                              key={idx}
                              className="px-3 py-2.5 font-bold text-[#212E61] whitespace-nowrap"
                            >
                              {cell || `Column ${idx + 1}`}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6EAF0]">
                        {sheetRows.slice(1).map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-[#F7F8FA]/60">
                            {(sheetRows[0] || []).map((_, cIdx) => (
                              <td
                                key={cIdx}
                                className="px-3 py-2 text-[#475569] max-w-[260px] truncate"
                              >
                                {row[cIdx] || ""}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: GOOGLE MEET & CALENDAR */}
      {activeTab === "MEET" && (
        <WorkspaceMeetPanel
          accessToken={accessToken}
          onFeedback={setFeedback}
          onError={handleWorkspaceError}
          onRequestConfirm={setPendingConfirm}
          prefill={meetPrefill}
        />
      )}

      {/* TAB 4: GOOGLE CONTACTS */}
      {activeTab === "CONTACTS" && (
        <WorkspaceContactsPanel
          accessToken={accessToken}
          onFeedback={setFeedback}
          onError={handleWorkspaceError}
          onRequestConfirm={setPendingConfirm}
          prefill={contactPrefill}
        />
      )}

      {/* Custom Confirmation Modal (no window.confirm) */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-6 max-w-md w-full space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-[#212E61]">{pendingConfirm.title}</h3>
            <p className="text-sm text-[#475569] leading-relaxed">{pendingConfirm.description}</p>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setPendingConfirm(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={busy}
                className="bg-[#212E61] hover:bg-[#1A2550] text-white"
                onClick={async () => {
                  const action = pendingConfirm.onConfirm;
                  setPendingConfirm(null);
                  await action();
                }}
              >
                {pendingConfirm.confirmLabel}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
