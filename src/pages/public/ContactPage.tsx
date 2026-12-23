import React, { useState, useEffect } from "react";
import MainLayout from "../../components/layout/MainLayout";
import { SEOHead } from "../../components/SEOHead";
import { MapPin, Phone, Mail, Clock, ShieldCheck, Send, CheckCircle2 } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { db } from "../../lib/firebase";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { sanitizeCmsContact } from "../../lib/cmsDefaults";
import { NigeriaLocationSelector } from "../../components/ui/NigeriaLocationSelector";
import {
  buildPublicSocialMediaList,
  type PublicSocialMediaAccount,
} from "../../lib/socialPlatforms";
import SocialPlatformIcon from "../../components/common/SocialPlatformIcon";

export default function ContactPage() {
  const [cmsData, setCmsData] = useState<any>(null);
  const [socialLinks, setSocialLinks] = useState<PublicSocialMediaAccount[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("Client Care Inquiry");
  const [locationLga, setLocationLga] = useState("Imo State: Owerri Municipal");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sentNotice, setSentNotice] = useState("");
  const [errorNotice, setErrorNotice] = useState("");

  useEffect(() => {
    const unsubContact = onSnapshot(doc(db, "cms", "contact"), (snap) => {
      if (snap.exists()) setCmsData(snap.data());
    });
    const unsubSocial = onSnapshot(
      doc(db, "cms", "social_media"),
      (snap) => {
        if (snap.exists()) {
          setSocialLinks(buildPublicSocialMediaList(snap.data()?.accounts));
        } else {
          setSocialLinks([]);
        }
      },
      () => setSocialLinks([])
    );
    return () => {
      unsubContact();
      unsubSocial();
    };
  }, []);

  const cleanContact = sanitizeCmsContact(cmsData);
  const primaryPhone = cleanContact.phone;
  const generalEmail = cleanContact.email;
  const physicalAddress = cleanContact.address;
  const emergencyPhone = cleanContact.emergency;

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorNotice("");
    setSentNotice("");

    if (!name.trim() || !email.trim() || !message.trim()) {
      setErrorNotice("Please provide your name, email address, and message before sending.");
      return;
    }

    setSubmitting(true);
    const id = `INQ-${Date.now()}`;
    try {
      await setDoc(doc(db, "inquiries", id), {
        id,
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim(),
        locationLga: locationLga.trim(),
        message: message.trim(),
        status: "NEW",
        createdAt: new Date().toISOString(),
      }).catch(() => {});

      const resp = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          subject: subject.trim(),
          locationLga: locationLga.trim(),
          message: message.trim(),
        }),
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        throw new Error(errData?.error || "Could not submit your inquiry right now.");
      }

      setSentNotice(
        "Thank you. Your inquiry has been received by our Owerri Care Coordinator team."
      );
      setName("");
      setEmail("");
      setLocationLga("Imo State: Owerri Municipal");
      setMessage("");
    } catch {
      setErrorNotice("Could not submit your inquiry right now. Please call us directly.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MainLayout>
      <SEOHead
        title="Contact VACS | Book Caregiver Service or Ask Us"
        description="Contact VACS in Owerri, Lagos, and Abuja to book a home caregiver service, live-in care, or ask about open caregiver jobs."
        keywords="caregiver service contact, book home caregiver Nigeria, live-in home caregiver inquiry, caregiver jobs near me Owerri Lagos Abuja"
        canonicalPath="/contact"
        schema={{
          "@type": "ContactPage",
          name: "Contact VACS | Book Caregiver Service or Ask Us",
          description:
            "Contact VACS in Owerri, Lagos, and Abuja to book a non-medical home caregiver service, live-in care, or ask about open caregiver jobs.",
        }}
      />
      <section className="pt-20 sm:pt-24 lg:pt-32 pb-16 px-4 sm:px-6 lg:px-8 bg-[#F7F8FA]">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 space-y-6">
              <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
                Family &amp; Care Support
              </p>
              <h1 className="text-[clamp(2rem,4vw,3rem)] font-extrabold text-[#212E61] tracking-tight leading-tight break-words">
                Contact VACS Nigeria
              </h1>
              <p className="text-base text-[#667085] leading-relaxed">
                Reach us in Owerri, Lagos, or Abuja. Our care team is ready to help your family.
              </p>

              <div className="space-y-5 pt-2">
                <ContactItem
                  icon={<Phone />}
                  label="General Inquiry Line"
                  value={primaryPhone}
                  href={`tel:${primaryPhone.replace(/[^+\d]/g, "")}`}
                />
                <ContactItem
                  icon={<Phone className="text-[#86602B]" />}
                  label="24/7 Care Support Line"
                  value={emergencyPhone}
                  href={`tel:${emergencyPhone.replace(/[^+\d]/g, "")}`}
                />
                <ContactItem
                  icon={<Mail />}
                  label="Care Admissions Email"
                  value={generalEmail}
                  href={`mailto:${generalEmail}`}
                />
                <ContactItem
                  icon={<MapPin />}
                  label="Headquarters"
                  value={physicalAddress}
                />
              </div>

              <div className="pt-4 border-t border-[#E6EAF0] flex items-center gap-3 text-sm font-semibold text-[#212E61]">
                <Clock size={18} className="text-[#86602B] shrink-0" />
                <span>Mon to Sat 8:00 AM to 6:00 PM WAT · 24/7 On-Call Standby</span>
              </div>

              {socialLinks.length > 0 && (
                <div className="pt-4 border-t border-[#E6EAF0] space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#212E61]">
                    Official Social Channels
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    {socialLinks.map((account) => (
                      <a
                        key={account.id}
                        href={account.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={account.handle ? `${account.label} (${account.handle})` : account.label}
                        className="inline-flex items-center gap-2 min-h-[42px] px-3.5 rounded-xl bg-white border border-[#E6EAF0] hover:border-[#212E61] text-xs font-bold text-[#212E61] transition-colors shadow-2xs"
                      >
                        <SocialPlatformIcon
                          platform={account.platform}
                          size={16}
                          tone="brand"
                        />
                        <span>{account.label}</span>
                        {account.handle && (
                          <span className="text-[11px] font-medium text-[#667085]">
                            {account.handle}
                          </span>
                        )}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 bg-white p-6 sm:p-10 rounded-2xl border border-[#E6EAF0] shadow-sm space-y-6">
              <div>
                <h2 className="text-2xl font-bold text-[#212E61]">Send Us a Message</h2>
                <p className="text-sm text-[#667085] mt-1">
                  Share your city and how we can help your household.
                </p>
              </div>

              {sentNotice && (
                <div className="p-4 rounded-xl bg-[#EEF6F6] border border-[#A3C7CF] text-[#212E61] text-sm font-semibold flex items-start gap-2.5">
                  <CheckCircle2 size={18} className="shrink-0 mt-0.5 text-[#065F46]" />
                  <span>{sentNotice}</span>
                </div>
              )}

              {errorNotice && (
                <div className="p-4 rounded-xl bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-sm font-semibold">
                  {errorNotice}
                </div>
              )}

              <form className="space-y-5" onSubmit={handleInquirySubmit}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263044]">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Adaora Nwosu"
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] focus:border-[#212E61] focus:bg-white outline-none"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-[#263044]">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="family@example.com"
                      className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] focus:border-[#212E61] focus:bg-white outline-none"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#263044]">
                    Inquiry Topic
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Client Care Inquiry"
                    className="w-full h-11 px-3.5 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl text-sm font-medium text-[#263044] focus:border-[#212E61] focus:bg-white outline-none"
                  />
                </div>

                <NigeriaLocationSelector
                  compact
                  required={false}
                  value={locationLga}
                  onChange={setLocationLga}
                  label="Region, State & Area (LGA)"
                />

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#263044]">
                    Message *
                  </label>
                  <textarea
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl px-3.5 py-3 text-sm font-medium text-[#263044] focus:outline-none focus:border-[#212E61] focus:bg-white transition-colors resize-none"
                    placeholder="Tell us about your family's care needs..."
                    required
                  />
                </div>

                <Button
                  type="submit"
                  disabled={submitting}
                  size="lg"
                  className="w-full rounded-xl gap-2"
                >
                  <Send size={16} />
                  <span>{submitting ? "Sending Inquiry..." : "Send Inquiry"}</span>
                </Button>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* Trust Banner */}
      <section className="py-14 px-4 sm:px-6 lg:px-8 bg-white border-t border-[#E6EAF0]">
        <div className="max-w-4xl mx-auto flex flex-col items-center text-center space-y-3">
          <div className="w-12 h-12 bg-[#EEF6F6] text-[#212E61] rounded-xl flex items-center justify-center">
            <ShieldCheck size={24} />
          </div>
          <h3 className="text-xl font-bold text-[#212E61]">Protected Family &amp; Care Records</h3>
          <p className="text-sm text-[#667085]">
            Private, non-medical home care and family support across Nigeria.
          </p>
        </div>
      </section>
    </MainLayout>
  );
}

function ContactItem({ icon, label, value, href }: any) {
  const content = (
    <div className="flex items-start gap-4 group">
      <div className="w-11 h-11 bg-white text-[#212E61] rounded-xl flex items-center justify-center shrink-0 border border-[#E6EAF0] group-hover:bg-[#212E61] group-hover:text-white transition-colors">
        {React.cloneElement(icon, { size: 20 })}
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[#667085]">{label}</p>
        <p className="text-base font-bold text-[#212E61] break-words group-hover:text-[#86602B] transition-colors">
          {value}
        </p>
      </div>
    </div>
  );

  if (href) {
    return (
      <a href={href} className="block">
        {content}
      </a>
    );
  }
  return content;
}
