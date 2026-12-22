import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Plus,
  Share2,
  Trash2,
  X,
} from "lucide-react";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../../lib/firebase";
import { Button } from "../ui/Button";
import SocialPlatformIcon from "../common/SocialPlatformIcon";
import {
  DEFAULT_SOCIAL_MEDIA_ACCOUNTS,
  SOCIAL_PLATFORM_PRESETS,
  getPresetById,
  normalizeSocialUrl,
  sanitizePublicSocialMediaDoc,
  validateSocialAccountInput,
  type AdminSocialMediaDoc,
  type SocialMediaAccount,
  type SocialPlatformId,
} from "../../lib/socialPlatforms";
import { logAudit } from "../../lib/audit";
import { formatWatTime } from "../../lib/nigeriaTime";
import { cn } from "../../lib/utils";

interface SocialMediaManagerProps {
  user: any;
}

export default function SocialMediaManager({ user }: SocialMediaManagerProps) {
  const [accounts, setAccounts] = useState<SocialMediaAccount[]>(DEFAULT_SOCIAL_MEDIA_ACCOUNTS);
  const [lastUpdatedIso, setLastUpdatedIso] = useState<string>("");
  const [lastUpdatedBy, setLastUpdatedBy] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [formPlatform, setFormPlatform] = useState<SocialPlatformId>("facebook");
  const [formLabel, setFormLabel] = useState("Facebook");
  const [formHandle, setFormHandle] = useState("");
  const [formUrl, setFormUrl] = useState("");
  const [formEnabled, setFormEnabled] = useState(true);
  const [formOrder, setFormOrder] = useState(1);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const adminRef = doc(db, "admin_settings", "social_media");
    const unsub = onSnapshot(
      adminRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<AdminSocialMediaDoc>;
          const list = Array.isArray(data.accounts) ? data.accounts : [];
          setAccounts(
            list
              .map((item, idx) => ({
                id: String(item.id || `soc-${idx + 1}`),
                platform: getPresetById(item.platform).id,
                label: String(item.label || getPresetById(item.platform).name),
                handle: String(item.handle || ""),
                url: String(item.url || ""),
                enabled: item.enabled !== false,
                displayOrder: Number.isFinite(Number(item.displayOrder))
                  ? Number(item.displayOrder)
                  : idx + 1,
                updatedAt: item.updatedAt,
              }))
              .sort((a, b) => a.displayOrder - b.displayOrder)
          );
          setLastUpdatedIso(String(data.updatedAt || ""));
          setLastUpdatedBy(String(data.updatedByEmail || ""));
        } else {
          setAccounts(DEFAULT_SOCIAL_MEDIA_ACCOUNTS);
        }
        setLoading(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, "admin_settings/social_media");
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const activeAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.enabled && /^https?:\/\//i.test(normalizeSocialUrl(a.url)))
        .sort((a, b) => a.displayOrder - b.displayOrder),
    [accounts]
  );

  const persistSocialAccounts = async (
    nextList: SocialMediaAccount[],
    auditAction: string,
    auditSummary: string
  ) => {
    if (!auth.currentUser) {
      setFeedback({
        type: "error",
        text: "Please sign in with Super Admin credentials before saving website social links.",
      });
      return false;
    }

    setSaving(true);
    setFeedback(null);
    const nowIso = new Date().toISOString();
    const actorEmail = auth.currentUser?.email || user?.email || "princewill.iwuoha@gmail.com";
    const actorName = user?.fullName || "Super Admin";
    const normalizedList: SocialMediaAccount[] = nextList
      .map((item, index) => ({
        id: String(item.id || `soc-${Date.now()}-${index + 1}`).slice(0, 80),
        platform: getPresetById(item.platform).id,
        label: String(item.label || getPresetById(item.platform).name).trim().slice(0, 80),
        handle: String(item.handle || "").trim().slice(0, 80),
        url: normalizeSocialUrl(item.url),
        enabled: Boolean(item.enabled),
        displayOrder: index + 1,
        updatedAt: item.updatedAt || nowIso,
      }))
      .slice(0, 30);

    try {
      const adminPayload: AdminSocialMediaDoc = {
        accounts: normalizedList,
        updatedAt: nowIso,
        updatedByEmail: actorEmail,
        updatedByName: actorName,
      };
      const publicPayload = sanitizePublicSocialMediaDoc(normalizedList, nowIso);

      await Promise.all([
        setDoc(doc(db, "admin_settings", "social_media"), adminPayload),
        setDoc(doc(db, "cms", "social_media"), publicPayload),
      ]);

      await logAudit(actorEmail, auditAction, auditSummary, "global");
      setFeedback({
        type: "success",
        text: `Saved cleanly. ${publicPayload.accounts.length} active link${publicPayload.accounts.length === 1 ? "" : "s"} shown on the website.`,
      });
      return true;
    } catch (err: any) {
      handleFirestoreError(err, OperationType.UPDATE, "cms/social_media");
      setFeedback({
        type: "error",
        text: err?.message || "Could not save social media links right now.",
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const openAddModal = () => {
    const firstUnused =
      SOCIAL_PLATFORM_PRESETS.find(
        (p) => p.id !== "custom" && !accounts.some((a) => a.platform === p.id)
      ) || SOCIAL_PLATFORM_PRESETS[0];
    setEditingId(null);
    setFormPlatform(firstUnused.id);
    setFormLabel(firstUnused.name);
    setFormHandle("");
    setFormUrl("");
    setFormEnabled(true);
    setFormOrder(accounts.length + 1);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: SocialMediaAccount) => {
    setEditingId(item.id);
    setFormPlatform(item.platform);
    setFormLabel(item.label);
    setFormHandle(item.handle);
    setFormUrl(item.url);
    setFormEnabled(item.enabled);
    setFormOrder(item.displayOrder);
    setFormError(null);
    setModalOpen(true);
  };

  const duplicatePlatformMatch = useMemo(
    () =>
      accounts.find(
        (a) => a.platform === formPlatform && a.platform !== "custom" && a.id !== editingId
      ),
    [accounts, formPlatform, editingId]
  );

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const errMsg = validateSocialAccountInput({
      platform: formPlatform,
      label: formLabel,
      url: formUrl,
    });
    if (errMsg) {
      setFormError(errMsg);
      return;
    }

    const nowIso = new Date().toISOString();
    const normalizedUrl = normalizeSocialUrl(formUrl);
    const cleanItem: SocialMediaAccount = {
      id: editingId || `soc-${formPlatform}-${Date.now()}`,
      platform: formPlatform,
      label: formLabel.trim(),
      handle: formHandle.trim(),
      url: normalizedUrl,
      enabled: formEnabled,
      displayOrder: Math.max(1, Number(formOrder) || 1),
      updatedAt: nowIso,
    };

    let updated: SocialMediaAccount[];
    if (editingId) {
      updated = accounts.map((a) => (a.id === editingId ? cleanItem : a));
    } else {
      updated = [...accounts, cleanItem];
    }
    updated.sort((a, b) => a.displayOrder - b.displayOrder);

    const ok = await persistSocialAccounts(
      updated,
      editingId ? "SOCIAL_MEDIA_UPDATED" : "SOCIAL_MEDIA_ADDED",
      `${editingId ? "Updated" : "Added"} ${cleanItem.label} (${cleanItem.url})`
    );
    if (ok) {
      setModalOpen(false);
    }
  };

  const handleToggleVisibility = async (item: SocialMediaAccount) => {
    const nextEnabled = !item.enabled;
    const updated = accounts.map((a) =>
      a.id === item.id ? { ...a, enabled: nextEnabled, updatedAt: new Date().toISOString() } : a
    );
    await persistSocialAccounts(
      updated,
      "SOCIAL_MEDIA_VISIBILITY",
      `${nextEnabled ? "Showed" : "Hid"} ${item.label} on the public website`
    );
  };

  const handleMoveOrder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= accounts.length) return;
    const reordered = [...accounts];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    await persistSocialAccounts(
      reordered,
      "SOCIAL_MEDIA_REORDERED",
      `Changed footer order for ${moved.label}`
    );
  };

  const handleDelete = async (item: SocialMediaAccount) => {
    const updated = accounts.filter((a) => a.id !== item.id);
    const ok = await persistSocialAccounts(
      updated,
      "SOCIAL_MEDIA_DELETED",
      `Removed social media account ${item.label}`
    );
    if (ok) {
      setConfirmDeleteId(null);
    }
  };

  if (loading) {
    return (
      <div className="p-12 text-center text-sm font-medium text-[#667085]">
        Loading social media settings...
      </div>
    );
  }

  const selectedPreset = getPresetById(formPlatform);

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E6EAF0] pb-5">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#86602B]">
            <Share2 size={14} /> Website Management · Footer &amp; Contact Links
          </span>
          <h3 className="text-xl font-bold text-[#212E61] mt-1">
            Official Social Media Accounts
          </h3>
          <p className="text-xs sm:text-sm text-[#667085] mt-0.5 max-w-2xl">
            Add your real social links here. Only active links appear in the public website footer and Contact page.
          </p>
        </div>

        <Button
          type="button"
          onClick={openAddModal}
          disabled={saving}
          className="h-11 px-5 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-2 shrink-0 self-start sm:self-auto"
        >
          <Plus size={16} />
          Add Social Media Account
        </Button>
      </div>

      {feedback && (
        <div
          className={cn(
            "p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2",
            feedback.type === "success"
              ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]"
          )}
        >
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Live Website Footer Preview */}
      <div className="rounded-2xl bg-[#212E61] text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#CEA663]">
            Live Website Footer Preview
          </p>
          <p className="text-xs text-slate-300 mt-0.5">
            {activeAccounts.length > 0
              ? `Showing ${activeAccounts.length} active profile${activeAccounts.length === 1 ? "" : "s"} in display order.`
              : "No social links are shown on the public website yet. Add and enable an account below."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeAccounts.length === 0 ? (
            <span className="px-3 py-1.5 rounded-lg bg-white/10 text-xs text-slate-300 border border-white/10">
              0 active links on website
            </span>
          ) : (
            activeAccounts.map((acc) => (
              <a
                key={acc.id}
                href={acc.url}
                target="_blank"
                rel="noopener noreferrer"
                title={acc.label}
                className="w-10 h-10 rounded-xl bg-white/10 hover:bg-[#CEA663] text-white hover:text-[#212E61] border border-white/15 flex items-center justify-center transition-colors"
              >
                <SocialPlatformIcon platform={acc.platform} size={18} tone="current" />
              </a>
            ))
          )}
        </div>
      </div>

      {/* Managed Accounts List */}
      {accounts.length === 0 ? (
        <div className="border border-dashed border-[#CBD5E1] rounded-2xl p-10 text-center space-y-3 bg-[#F7F8FA]">
          <div className="w-12 h-12 rounded-2xl bg-white border border-[#E6EAF0] text-[#212E61] flex items-center justify-center mx-auto">
            <Share2 size={22} />
          </div>
          <h4 className="text-base font-bold text-[#212E61]">No social accounts added yet</h4>
          <p className="text-xs text-[#667085] max-w-md mx-auto">
            VACS keeps social icons hidden until you enter your verified company pages (Instagram, Facebook, TikTok, LinkedIn, YouTube, X, WhatsApp, and more).
          </p>
          <Button
            type="button"
            onClick={openAddModal}
            className="h-10 px-5 rounded-xl bg-[#212E61] text-white text-xs font-semibold gap-1.5"
          >
            <Plus size={15} /> Add First Social Account
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {accounts.map((acc, index) => (
            <div
              key={acc.id}
              className={cn(
                "rounded-2xl border p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors",
                acc.enabled ? "bg-white border-[#E6EAF0]" : "bg-[#F7F8FA] border-[#E6EAF0] opacity-80"
              )}
            >
              <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] flex items-center justify-center shrink-0">
                  <SocialPlatformIcon platform={acc.platform} size={20} tone="brand" />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[#212E61]">{acc.label}</span>
                    {acc.handle && (
                      <span className="text-xs font-medium text-[#667085]">{acc.handle}</span>
                    )}
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded text-[11px] font-semibold",
                        acc.enabled
                          ? "bg-[#D1FAE5] text-[#065F46]"
                          : "bg-slate-200 text-[#475569]"
                      )}
                    >
                      {acc.enabled ? "Visible on Website" : "Hidden"}
                    </span>
                  </div>
                  <a
                    href={acc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-[#212E61] hover:text-[#86602B] hover:underline break-all"
                  >
                    <span>{acc.url}</span>
                    <ExternalLink size={12} className="shrink-0" />
                  </a>
                  {acc.updatedAt && (
                    <p className="text-[11px] text-[#667085]">
                      Order #{index + 1} · Updated {formatWatTime(acc.updatedAt, false)}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleMoveOrder(index, -1)}
                  disabled={saving || index === 0}
                  title="Move earlier"
                  className="h-9 w-9 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#F7F8FA] disabled:opacity-40 flex items-center justify-center text-[#212E61] cursor-pointer"
                >
                  <ArrowUp size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveOrder(index, 1)}
                  disabled={saving || index === accounts.length - 1}
                  title="Move later"
                  className="h-9 w-9 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#F7F8FA] disabled:opacity-40 flex items-center justify-center text-[#212E61] cursor-pointer"
                >
                  <ArrowDown size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleVisibility(acc)}
                  disabled={saving}
                  className="h-9 px-3 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#F7F8FA] inline-flex items-center gap-1.5 text-xs font-semibold text-[#263044] cursor-pointer"
                >
                  {acc.enabled ? <EyeOff size={14} /> : <Eye size={14} />}
                  <span>{acc.enabled ? "Hide" : "Show"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(acc)}
                  disabled={saving}
                  className="h-9 px-3 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#F7F8FA] inline-flex items-center gap-1.5 text-xs font-semibold text-[#212E61] cursor-pointer"
                >
                  <Edit3 size={14} />
                  <span>Edit</span>
                </button>

                {confirmDeleteId === acc.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDelete(acc)}
                      disabled={saving}
                      className="h-9 px-3 rounded-lg bg-[#991B1B] text-white text-xs font-semibold cursor-pointer"
                    >
                      Confirm Remove
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="h-9 px-2.5 rounded-lg border border-[#E6EAF0] bg-white text-xs font-semibold text-[#667085] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(acc.id)}
                    disabled={saving}
                    aria-label={`Delete ${acc.label}`}
                    className="h-9 w-9 rounded-lg border border-[#FECACA] bg-white hover:bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {lastUpdatedIso && (
        <p className="text-xs text-[#667085]">
          Last updated {formatWatTime(lastUpdatedIso, false)}
          {lastUpdatedBy ? ` by ${lastUpdatedBy}` : ""}.
        </p>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E6EAF0] shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="bg-[#212E61] text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <SocialPlatformIcon platform={formPlatform} size={18} tone="light" />
                <h4 className="text-base font-bold">
                  {editingId ? "Edit Social Media Account" : "Add Social Media Account"}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs font-semibold">
                  {formError}
                </div>
              )}

              {duplicatePlatformMatch && (
                <div className="p-3 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-xs font-medium">
                  Note: You already added a {selectedPreset.name} link ({duplicatePlatformMatch.url}). You can edit that entry instead or keep both.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#263044] mb-1">
                    Platform
                  </label>
                  <select
                    value={formPlatform}
                    onChange={(e) => {
                      const nextId = e.target.value as SocialPlatformId;
                      setFormPlatform(nextId);
                      const preset = getPresetById(nextId);
                      if (!editingId || formLabel === selectedPreset.name) {
                        setFormLabel(preset.name);
                      }
                    }}
                    className="w-full h-11 px-3 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-medium text-[#263044]"
                  >
                    {SOCIAL_PLATFORM_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#263044] mb-1">
                    Display Name
                  </label>
                  <input
                    type="text"
                    value={formLabel}
                    onChange={(e) => setFormLabel(e.target.value)}
                    placeholder="e.g. Instagram"
                    maxLength={80}
                    required
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#263044] mb-1">
                  Profile Website Link (starts with https://)
                </label>
                <input
                  type="text"
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  placeholder={selectedPreset.placeholderUrl}
                  required
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#263044] mb-1">
                    Username / Handle (Optional)
                  </label>
                  <input
                    type="text"
                    value={formHandle}
                    onChange={(e) => setFormHandle(e.target.value)}
                    placeholder="@visitingangelsng"
                    maxLength={80}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm text-[#263044]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#263044] mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={formOrder}
                    onChange={(e) => setFormOrder(Number(e.target.value) || 1)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E6EAF0] bg-[#F7F8FA] text-sm font-mono text-[#263044]"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={formEnabled}
                  onChange={(e) => setFormEnabled(e.target.checked)}
                  className="rounded border-[#CBD5E1] text-[#212E61]"
                />
                <span className="text-xs font-semibold text-[#263044]">
                  Show this link immediately on the public website
                </span>
              </label>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                  className="h-10 px-4 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold"
                >
                  {saving ? "Saving..." : editingId ? "Save Changes" : "Save & Publish"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
