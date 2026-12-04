import React, { useState, useEffect } from "react";
import { db } from "../../lib/firebase";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { Button } from "../ui/Button";

export const TemplateEditor = () => {
  const [template, setTemplate] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    const fetchTemplate = async () => {
      const docRef = doc(db, "templates", "caregiver_assignment");
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        setTemplate(docSnap.data());
      }
      setLoading(false);
    };
    fetchTemplate();
  }, []);

  const handleSave = async () => {
    if (!template) return;
    setSaving(true);
    setFeedback(null);
    try {
      await updateDoc(doc(db, "templates", "caregiver_assignment"), {
        ...template,
        lastUpdated: new Date().toISOString(),
      });
      setFeedback({ type: "ok", text: "Message template saved." });
    } catch (error) {
      console.error(error);
      setFeedback({ type: "err", text: "Could not save template right now." });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="text-sm text-[#667085]">Loading template...</div>;
  if (!template) return <div className="text-sm text-[#667085]">Template not found.</div>;

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-bold text-[#212E61]">Caregiver Message Template</h3>
      {feedback && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold border ${
            feedback.type === "ok"
              ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
              : "bg-[#FEE2E2] border-[#FECACA] text-[#991B1B]"
          }`}
        >
          {feedback.text}
        </div>
      )}
      <input
        className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm text-[#263044] outline-none focus:border-[#212E61]"
        value={template.subject || template.title || ""}
        onChange={(e) => setTemplate({ ...template, subject: e.target.value, title: e.target.value })}
        placeholder="Message subject"
      />
      <textarea
        className="w-full p-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm text-[#263044] outline-none focus:border-[#212E61]"
        value={template.body || ""}
        onChange={(e) => setTemplate({ ...template, body: e.target.value })}
        rows={5}
        placeholder="Message text"
      />
      <Button onClick={handleSave} disabled={saving} className="rounded-xl">
        {saving ? "Saving..." : "Save Template"}
      </Button>
    </div>
  );
};
