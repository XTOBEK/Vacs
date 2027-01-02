import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Video,
  CreditCard,
} from "lucide-react";
import { auth } from "../../lib/firebase";
import { Button } from "../ui/Button";
import { cn } from "../../lib/utils";
import { safeParseJson } from "../../lib/safeJson";
import { ACADEMY_VIDEO_MANIFEST } from "../../lib/academyVideoManifest";

interface EnvKeyStatusItem {
  key: string;
  group: string;
  required: boolean;
  label: string;
  configured: boolean;
  impact: string;
  whereToFix: string;
}

interface EnvStatusResponse {
  checkedAtIso: string;
  summary: {
    total: number;
    connected: number;
    missing: number;
    requiredMissing: number;
  };
  items: EnvKeyStatusItem[];
}

export default function SuperAdminEnvStatusPanel() {
  const [data, setData] = useState<EnvStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | "MISSING" | "CONNECTED">("ALL");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await auth.currentUser?.getIdToken().catch(() => null);
      if (!token) {
        setError("Please sign in as Super Admin to check which setup keys are connected.");
        setLoading(false);
        return;
      }
      const res = await fetch("/api/superadmin/env-status", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await safeParseJson(res);
      if (!res.ok) {
        setError(
          res.status === 403 || res.status === 401
            ? "Only the signed-in Super Admin can view this setup check."
            : payload?.error || "Could not check setup keys right now."
        );
        return;
      }
      setData(payload as EnvStatusResponse);
    } catch {
      setError("Network issue while checking setup keys. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleCopyKeyName = async (keyName: string) => {
    try {
      await navigator.clipboard.writeText(keyName);
      setCopiedKey(keyName);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === keyName ? null : prev));
      }, 2000);
    } catch {
      setCopiedKey(null);
    }
  };

  const groupedItems = useMemo(() => {
    const items = (data?.items || []).filter((item) => {
      if (filter === "MISSING") return !item.configured;
      if (filter === "CONNECTED") return item.configured;
      return true;
    });
    const map = new Map<string, EnvKeyStatusItem[]>();
    for (const item of items) {
      const list = map.get(item.group) || [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [data, filter]);

  const summary = data?.summary;

  return (
    <div className="space-y-6 font-sans text-[#263044]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EEF6F6] text-[#0F4C5C] border border-[#CFE0E5] text-xs font-semibold">
            <KeyRound size={13} />
            Read-Only Setup Check
          </span>
          <h2 className="text-2xl sm:text-[28px] font-bold text-[#212E61] tracking-tight mt-2">
            Setup &amp; Keys Status
          </h2>
          <p className="text-sm text-[#667085] mt-1">
            See which connections are ready and which ones still need attention before launch.
          </p>
        </div>
        <Button
          type="button"
          onClick={loadStatus}
          disabled={loading}
          className="h-11 px-5 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-semibold gap-2 shrink-0"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          {loading ? "Checking..." : "Check Again"}
        </Button>
      </div>

      {/* Security Guardrail Notice */}
      <div className="rounded-2xl bg-[#EEF6F6] border border-[#A3C7CF] p-4 sm:p-5 flex items-start gap-3">
        <Lock size={20} className="text-[#212E61] shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs sm:text-sm text-[#263044]">
          <p className="font-bold text-[#212E61]">Keys are kept safe on the server</p>
          <p className="text-[#475569] leading-relaxed">
            For safety, secret values are never shown or typed in this dashboard. To add or fix a missing key, copy its name below, open <strong>AI Studio → Settings → Secrets</strong>, save the value there, then click <strong>Check Again</strong> after the app restarts.
          </p>
        </div>
      </div>

      {/* Summary KPIs */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-[#212E61] text-white rounded-2xl p-4 sm:p-5 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">Total Checked</p>
            <p className="text-2xl font-bold tabular-nums">{summary.total}</p>
            <p className="text-xs text-slate-300">System connections</p>
          </div>
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#667085]">Connected</p>
            <p className="text-2xl font-bold text-[#065F46] tabular-nums">{summary.connected}</p>
            <p className="text-xs text-[#667085]">Ready to use</p>
          </div>
          <div className="bg-white border border-[#E6EAF0] rounded-2xl p-4 sm:p-5 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#667085]">Missing</p>
            <p className="text-2xl font-bold text-[#9A3412] tabular-nums">{summary.missing}</p>
            <p className="text-xs text-[#667085]">Not set in this server</p>
          </div>
          <div
            className={cn(
              "rounded-2xl p-4 sm:p-5 space-y-1 border",
              summary.requiredMissing > 0
                ? "bg-[#FEF2F2] border-[#FECACA]"
                : "bg-[#D1FAE5] border-[#A7F3D0]"
            )}
          >
            <p
              className={cn(
                "text-[11px] font-semibold uppercase tracking-wider",
                summary.requiredMissing > 0 ? "text-[#991B1B]" : "text-[#065F46]"
              )}
            >
              Needed for Launch
            </p>
            <p
              className={cn(
                "text-2xl font-bold tabular-nums",
                summary.requiredMissing > 0 ? "text-[#991B1B]" : "text-[#065F46]"
              )}
            >
              {summary.requiredMissing}
            </p>
            <p
              className={cn(
                "text-xs",
                summary.requiredMissing > 0 ? "text-[#991B1B]" : "text-[#065F46]"
              )}
            >
              {summary.requiredMissing > 0 ? "Required keys missing" : "All required keys ready"}
            </p>
          </div>
        </div>
      )}

      {/* Quick Action Links */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Link
          to="/admin/superadmin/email-center"
          className="bg-white border border-[#E6EAF0] hover:border-[#212E61]/40 rounded-2xl p-4 flex items-center justify-between gap-3 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#EEF6F6] text-[#212E61] flex items-center justify-center shrink-0">
              <Mail size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#212E61] truncate">Test Email Center</p>
              <p className="text-xs text-[#667085] truncate">Check Zoho mail logs</p>
            </div>
          </div>
          <ArrowRight size={16} className="text-[#667085] shrink-0" />
        </Link>

        <Link
          to="/admin/superadmin/feedback"
          className="bg-white border border-[#E6EAF0] hover:border-[#212E61]/40 rounded-2xl p-4 flex items-center justify-between gap-3 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
              <ClipboardList size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#212E61] truncate">Forms, Meet &amp; Contacts</p>
              <p className="text-xs text-[#667085] truncate">Feedback, calls &amp; outreach</p>
            </div>
          </div>
          <ArrowRight size={16} className="text-[#667085] shrink-0" />
        </Link>

        <Link
          to="/admin/superadmin/academy/videos"
          className="bg-white border border-[#E6EAF0] hover:border-[#212E61]/40 rounded-2xl p-4 flex items-center justify-between gap-3 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#FEF3C7] text-[#92400E] flex items-center justify-center shrink-0">
              <Video size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#212E61] truncate">Lesson Videos</p>
              <p className="text-xs text-[#667085] truncate">{ACADEMY_VIDEO_MANIFEST.length} videos &amp; captions</p>
            </div>
          </div>
          <ArrowRight size={16} className="text-[#667085] shrink-0" />
        </Link>

        <Link
          to="/admin/superadmin/payment-settings"
          className="bg-white border border-[#E6EAF0] hover:border-[#212E61]/40 rounded-2xl p-4 flex items-center justify-between gap-3 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#D1FAE5] text-[#065F46] flex items-center justify-center shrink-0">
              <CreditCard size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#212E61] truncate">Payment Gateways</p>
              <p className="text-xs text-[#667085] truncate">Bank &amp; card settings</p>
            </div>
          </div>
          <ArrowRight size={16} className="text-[#667085] shrink-0" />
        </Link>
      </div>

      {error && (
        <div className="rounded-2xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] p-4 flex items-center justify-between gap-3 text-sm font-semibold">
          <div className="flex items-center gap-2.5">
            <AlertTriangle size={18} className="shrink-0" />
            <span>{error}</span>
          </div>
          <Link
            to="/login/superadmin"
            className="px-3.5 py-1.5 rounded-lg bg-[#212E61] text-white text-xs font-semibold shrink-0"
          >
            Sign In
          </Link>
        </div>
      )}

      {/* Filter Bar */}
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-white border border-[#E6EAF0] p-1 gap-1">
            {(
              [
                { id: "ALL", label: `All (${summary?.total || 0})` },
                { id: "MISSING", label: `Missing (${summary?.missing || 0})` },
                { id: "CONNECTED", label: `Connected (${summary?.connected || 0})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  "px-3.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer",
                  filter === tab.id
                    ? "bg-[#212E61] text-white"
                    : "text-[#475569] hover:bg-[#F7F8FA]"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-[#667085]">
            Last checked: {new Date(data.checkedAtIso).toLocaleTimeString()}
          </p>
        </div>
      )}

      {/* Grouped Key Status Cards */}
      {loading && !data ? (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center text-sm text-[#667085]">
          Checking server setup status...
        </div>
      ) : groupedItems.length === 0 && !error ? (
        <div className="bg-white border border-[#E6EAF0] rounded-2xl p-10 text-center space-y-2">
          <ShieldCheck size={28} className="mx-auto text-[#065F46]" />
          <p className="text-sm font-bold text-[#212E61]">Nothing to show in this filter</p>
          <p className="text-xs text-[#667085]">Switch to All to see every connection check.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedItems.map(([groupName, items]) => (
            <section
              key={groupName}
              className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden"
            >
              <div className="px-5 py-3.5 bg-[#F7F8FA] border-b border-[#E6EAF0] flex items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-[#212E61]">{groupName}</h3>
                <span className="text-xs font-semibold text-[#667085] tabular-nums">
                  {items.filter((i) => i.configured).length}/{items.length} ready
                </span>
              </div>
              <div className="divide-y divide-[#E6EAF0]">
                {items.map((item) => (
                  <div
                    key={item.key}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#212E61]">{item.label}</span>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border",
                            item.configured
                              ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                              : item.required
                                ? "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]"
                                : "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                          )}
                        >
                          {item.configured ? (
                            <CheckCircle2 size={12} />
                          ) : (
                            <AlertTriangle size={12} />
                          )}
                          {item.configured ? "Connected" : "Missing"}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#F7F8FA] text-[#475569] border border-[#E6EAF0]">
                          {item.required ? "Required" : "Optional"}
                        </span>
                      </div>

                      <p className="text-xs text-[#475569] leading-relaxed">{item.impact}</p>
                      {!item.configured && (
                        <p className="text-xs text-[#667085]">
                          <strong className="text-[#212E61]">Where to fix:</strong> {item.whereToFix}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <code className="px-2.5 py-1.5 rounded-lg bg-[#F7F8FA] border border-[#E6EAF0] text-[11px] font-mono text-[#263044]">
                        {item.key}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopyKeyName(item.key)}
                        className="inline-flex items-center gap-1 px-3 h-9 rounded-lg border border-[#E6EAF0] bg-white hover:bg-[#F7F8FA] text-xs font-semibold text-[#212E61] cursor-pointer"
                      >
                        {copiedKey === item.key ? <Check size={13} /> : <Copy size={13} />}
                        <span>{copiedKey === item.key ? "Copied" : "Copy"}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
