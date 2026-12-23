import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  GraduationCap,
  HeartHandshake,
  MessageCircle,
  Printer,
  Share2,
  X,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { buildReferralUrls } from "../../lib/referralEngine";
import { cn } from "../../lib/utils";
import { Button } from "../ui/Button";
import serviceMobilityImg from "../../assets/images/service_campaign_hero_1797700660804.jpg";
import serviceCompanionImg from "../../assets/images/service_companion_hero_1797700675370.jpg";
import schoolClassroomImg from "../../assets/images/school_campaign_clean_1797700674745.jpg";

export type CampaignCategory = "SERVICE" | "SCHOOL";

interface CampaignTemplate {
  id: string;
  category: CampaignCategory;
  tag: string;
  title: string;
  subtitle: string;
  audience: string;
  offer: string;
  highlights: string[];
  image: string;
  imageAlt: string;
  targetLinkType: "HOME_CARE" | "ACADEMY";
  whatsappMessage: (link: string, handle: string) => string;
  socialCaption: (link: string, handle: string) => string;
  smsCopy: (link: string) => string;
}

const CAMPAIGN_TEMPLATES: CampaignTemplate[] = [
  {
    id: "svc-family-home-care",
    category: "SERVICE",
    tag: "Home Care Service",
    title: "Daily Care for Your Parents at Home",
    subtitle: "Help with meals, bathing, safe walking, and warm company in familiar surroundings.",
    audience: "Families caring for older parents in Nigeria or from abroad",
    offer: "5% off Month 1 for new families",
    highlights: [
      "Vetted caregivers with checked IDs and 2 guarantors",
      "6-hour, 8-hour, 12-hour, and 24-hour live-in plans",
      "Live shift check-ins reviewed by a Registered Nurse",
    ],
    image: serviceMobilityImg,
    imageAlt: "VACS caregiver helping an older Nigerian woman walk safely in a bright living room",
    targetLinkType: "HOME_CARE",
    whatsappMessage: (link) =>
      `Looking for a trusted caregiver for Mum or Dad at home in Nigeria?\n\nVisiting Angels Caregivers Solutions (VACS) sends vetted helpers for meals, bathing, safe walking, and daily company.\n\nUse my link to get 5% off your first month:\n${link}`,
    socialCaption: (link, handle) =>
      `Peace of mind for your parents starts at home.\n\nVACS gives families trained, vetted daily helpers with live shift check-ins and nurse oversight (non-medical home care).\n\n${handle ? `Book with my code @${handle}` : "Book with my link"} for 5% off Month 1:\n${link}\n\n#VACSNigeria #HomeCareNigeria #ElderCare`,
    smsCopy: (link) =>
      `Need trusted daily home care for a loved one in Nigeria? Book VACS with 5% off Month 1: ${link}`,
  },
  {
    id: "svc-companion-care",
    category: "SERVICE",
    tag: "Companion Care",
    title: "Warm Company & Light Home Help",
    subtitle: "Friendly daytime visits so older adults stay active, fed, and safe every day.",
    audience: "Working adult children whose parents spend weekdays alone",
    offer: "5% off Month 1 + free home care chat",
    highlights: [
      "Friendly conversation, tea, and meal reminders",
      "Help with light tidying, errands, and gentle walks",
      "Simple phone updates sent after each shift",
    ],
    image: serviceCompanionImg,
    imageAlt: "VACS caregiver sharing warm tea and conversation with a smiling older Nigerian man",
    targetLinkType: "HOME_CARE",
    whatsappMessage: (link) =>
      `Busy at work and worried about a parent staying home alone all day?\n\nVACS Companion Care offers friendly daytime visits with meals, safe company, and simple phone updates.\n\nGet 5% off your first month with my link:\n${link}`,
    socialCaption: (link, handle) =>
      `No parent should spend every day alone.\n\nVACS Companion Care pairs your family with a friendly, vetted daytime helper for meals, conversation, and safe routines.\n\n${handle ? `Start with @${handle}` : "Start with my link"} for 5% off Month 1:\n${link}\n\n#CompanionCare #VACSHomeCare`,
    smsCopy: (link) =>
      `VACS Companion Care keeps parents safe and happy while you work. Get 5% off Month 1: ${link}`,
  },
  {
    id: "svc-respite-standby",
    category: "SERVICE",
    tag: "On-Call Standby",
    title: "Backup Home Help When Plans Change",
    subtitle: "Keep your family file ready for fast 24-hour live-in or short-term relief visits.",
    audience: "Busy households and solo adults needing reliable backup help",
    offer: "5% off your first booked stay",
    highlights: [
      "2 to 4 hour caregiver arrival window when active",
      "Ideal after a hospital discharge or family travel",
      "Strictly non-medical home support and supervision",
    ],
    image: serviceMobilityImg,
    imageAlt: "Smiling caregiver walking beside an older adult inside a comfortable living room",
    targetLinkType: "HOME_CARE",
    whatsappMessage: (link) =>
      `Need quick backup help at home after a hospital visit or while traveling?\n\nVACS keeps vetted caregivers on standby for short stays and 24-hour relief visits.\n\nSave 5% on your first booking here:\n${link}`,
    socialCaption: (link, handle) =>
      `Life changes fast. Your care plan can stay ready.\n\nWith VACS Standby Care, vetted caregivers can step in for short stays or family travel relief.\n\n${handle ? `Register with @${handle}` : "Register with my link"} for 5% off your first booking:\n${link}\n\n#RespiteCare #VACSNigeria`,
    smsCopy: (link) =>
      `Need short-term backup home care in Nigeria? Register with VACS for 5% off: ${link}`,
  },
  {
    id: "sch-pca-foundation",
    category: "SCHOOL",
    tag: "School Campaign · Level 1",
    title: "Start a Caregiver Career (PCA)",
    subtitle: "Practical 4-level caregiver training with real home routines, exams, and certificates.",
    audience: "New learners, career changers, and helpers seeking a certificate",
    offer: "5% off first course fee",
    highlights: [
      "Step-by-step weekly lessons built for real homes",
      "Learn online or at our Owerri training center",
      "Pathway from PCA (Level 1) up to SCA II (Level 4)",
    ],
    image: schoolClassroomImg,
    imageAlt: "Nigerian caregiver learners taking notes with a friendly instructor in a tidy classroom",
    targetLinkType: "ACADEMY",
    whatsappMessage: (link) =>
      `Want a practical career helping families at home?\n\nJoin VACS Training Academy to earn your Personal Care Assistant (PCA) certificate step by step, online or in Owerri.\n\nUse my link for 5% off your first course fee:\n${link}`,
    socialCaption: (link, handle) =>
      `Ready to build a respected caregiving career?\n\nVACS Training Academy teaches practical home care week by week from Level 1 (PCA) to Level 4 (SCA II).\n\n${handle ? `Enroll with @${handle}` : "Enroll with my link"} for 5% off your first fee:\n${link}\n\n#VACSAcademy #CaregiverTraining #Owerri`,
    smsCopy: (link) =>
      `Train as a certified caregiver with VACS Academy. Get 5% off your first course fee: ${link}`,
  },
  {
    id: "sch-hca-upgrade",
    category: "SCHOOL",
    tag: "School Campaign · Level 2–4",
    title: "Upgrade Your Care Skills & Rank",
    subtitle: "Move from basic home help to higher ranks with verified exams and hands-on labs.",
    audience: "Active caregivers and domestic helpers ready to earn higher rank pay",
    offer: "5% off tuition + verified digital certificate",
    highlights: [
      "Hands-on skills labs and practice nurse calls",
      "Public QR code on every graduate certificate",
      "Higher ranks qualify for better shift rates",
    ],
    image: schoolClassroomImg,
    imageAlt: "Caregiver training cohort studying daily home-care workbooks together",
    targetLinkType: "ACADEMY",
    whatsappMessage: (link) =>
      `Already caring for older adults and ready to grow your pay?\n\nUpgrade your skills at VACS Training Academy (HCA, SCA I, and SCA II) with hands-on labs and a QR-verified certificate.\n\nGet 5% off tuition using my link:\n${link}`,
    socialCaption: (link, handle) =>
      `Grow your skills. Verify your name. Earn at a higher rank.\n\nVACS Academy offers Level 2 to Level 4 caregiver certification with practical labs and nurse feedback.\n\n${handle ? `Sign up via @${handle}` : "Sign up via my link"} for 5% off tuition:\n${link}\n\n#CaregiverCareer #VACSAcademy`,
    smsCopy: (link) =>
      `Upgrade your caregiver rank with VACS Academy. Use my link for 5% off tuition: ${link}`,
  },
];

export default function CampaignArtifactsPanel({
  handle,
  referralCode,
}: {
  handle?: string;
  referralCode?: string;
}) {
  const cleanHandle = String(handle || "").trim().replace(/^@+/, "");
  const cleanCode = String(referralCode || "").trim().toUpperCase();
  const shareIdentifier = cleanCode || cleanHandle;
  const displayIdentity = cleanCode
    ? cleanHandle
      ? `${cleanCode} (@${cleanHandle})`
      : cleanCode
    : cleanHandle
    ? `@${cleanHandle}`
    : "Setup Required";
  const urls = useMemo(
    () => (shareIdentifier ? buildReferralUrls(shareIdentifier) : null),
    [shareIdentifier]
  );
  const [activeTab, setActiveTab] = useState<CampaignCategory>("SERVICE");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [flyerCampaign, setFlyerCampaign] = useState<CampaignTemplate | null>(null);

  const visibleCampaigns = CAMPAIGN_TEMPLATES.filter((c) => c.category === activeTab);

  const getCampaignUrl = (c: CampaignTemplate) => {
    if (!urls) return "https://visitingangels.com.ng/signup";
    return c.targetLinkType === "HOME_CARE" ? urls.canonicalHomeCareUrl : urls.canonicalAcademyUrl;
  };

  const copyText = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#86602B]">
            Ready-to-Share Flyers &amp; Messages
          </p>
          <h3 className="text-xl font-bold text-[#212E61] mt-0.5">
            Service &amp; School Campaign Kit
          </h3>
          <p className="text-xs sm:text-sm text-[#667085] mt-1">
            Every flyer and message already includes your unique referral code:{" "}
            <span className="font-mono font-semibold text-[#212E61]">{displayIdentity}</span>.
          </p>
        </div>

        <div className="inline-flex p-1 bg-[#F7F8FA] border border-[#E6EAF0] rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("SERVICE")}
            className={cn(
              "inline-flex items-center gap-1.5 h-10 px-4 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap",
              activeTab === "SERVICE"
                ? "bg-[#212E61] text-white"
                : "text-[#667085] hover:text-[#212E61]"
            )}
          >
            <HeartHandshake size={14} />
            <span>Service Campaigns</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("SCHOOL")}
            className={cn(
              "inline-flex items-center gap-1.5 h-10 px-4 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap",
              activeTab === "SCHOOL"
                ? "bg-[#212E61] text-white"
                : "text-[#667085] hover:text-[#212E61]"
            )}
          >
            <GraduationCap size={14} />
            <span>School Campaigns</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-5">
        {visibleCampaigns.map((c) => {
          const link = getCampaignUrl(c);
          const captionToken = cleanCode || cleanHandle || "";
          const waText = c.whatsappMessage(link, captionToken);
          const socialText = c.socialCaption(link, captionToken);
          const smsText = c.smsCopy(link);
          const waHref = `https://wa.me/?text=${encodeURIComponent(waText)}`;

          return (
            <article
              key={c.id}
              className="bg-white border border-[#E6EAF0] rounded-2xl overflow-hidden flex flex-col justify-between shadow-xs"
            >
              <div>
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#212E61]">
                  <img
                    src={c.image}
                    alt={c.imageAlt}
                    className="w-full h-full object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#212E61]/85 via-[#212E61]/20 to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4 text-white">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#CEA663]">
                      {c.tag}
                    </p>
                    <h4 className="text-base font-extrabold leading-snug">{c.title}</h4>
                  </div>
                </div>

                <div className="p-5 space-y-3">
                  <p className="text-xs text-[#475569] leading-relaxed">{c.subtitle}</p>

                  <div className="rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] p-3 space-y-1 text-xs">
                    <p className="text-[#667085]">
                      <strong className="text-[#212E61]">Best for:</strong> {c.audience}
                    </p>
                    <p className="text-[#065F46] font-semibold">
                      Offer: {c.offer}
                    </p>
                  </div>

                  <ul className="space-y-1.5 text-xs text-[#263044]">
                    {c.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#CEA663] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="px-5 pb-5 pt-2 space-y-2 border-t border-[#F1F5F9]">
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-xl bg-[#065F46] hover:bg-[#044E3A] text-white text-xs font-bold whitespace-nowrap transition-colors"
                  >
                    <MessageCircle size={14} />
                    <span>WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setFlyerCampaign(c)}
                    className="inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <Printer size={14} />
                    <span>View Flyer</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => copyText(`${c.id}-social`, socialText)}
                    className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] text-[#212E61] text-[11px] font-bold whitespace-nowrap cursor-pointer"
                  >
                    {copiedId === `${c.id}-social` ? (
                      <>
                        <Check size={13} className="text-[#065F46]" />
                        <span className="text-[#065F46]">Copied Post</span>
                      </>
                    ) : (
                      <>
                        <Share2 size={13} />
                        <span>Copy Post</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(`${c.id}-sms`, smsText)}
                    className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-xl bg-[#F7F8FA] border border-[#E6EAF0] hover:border-[#212E61] text-[#212E61] text-[11px] font-bold whitespace-nowrap cursor-pointer"
                  >
                    {copiedId === `${c.id}-sms` ? (
                      <>
                        <Check size={13} className="text-[#065F46]" />
                        <span className="text-[#065F46]">Copied SMS</span>
                      </>
                    ) : (
                      <>
                        <Copy size={13} />
                        <span>Copy SMS</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Printable / Saveable Flyer Preview Modal */}
      {flyerCampaign && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[150] bg-[#212E61]/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto print:bg-white print:p-0"
        >
          <div className="bg-white rounded-3xl border border-[#E6EAF0] max-w-lg w-full overflow-hidden shadow-2xl my-auto">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#F7F8FA] border-b border-[#E6EAF0] print:hidden">
              <p className="text-xs font-bold text-[#212E61]">Printable Campaign Flyer</p>
              <button
                type="button"
                onClick={() => setFlyerCampaign(null)}
                aria-label="Close flyer preview"
                className="w-8 h-8 rounded-lg border border-[#E6EAF0] bg-white flex items-center justify-center text-[#667085] hover:text-[#212E61] cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="p-6 space-y-5 bg-white">
              <div className="rounded-2xl overflow-hidden border-2 border-[#212E61] bg-[#212E61] text-white">
                <div className="relative aspect-[16/9] w-full overflow-hidden">
                  <img
                    src={flyerCampaign.image}
                    alt={flyerCampaign.imageAlt}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#212E61] via-[#212E61]/30 to-transparent" />
                  <div className="absolute top-3 left-4 bg-[#212E61]/90 border border-[#CEA663] px-3 py-1 rounded-lg">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#CEA663]">
                      Visiting Angels Nigeria
                    </span>
                  </div>
                </div>

                <div className="p-5 space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#CEA663]">
                    {flyerCampaign.tag}
                  </p>
                  <h4 className="text-2xl font-extrabold leading-tight">
                    {flyerCampaign.title}
                  </h4>
                  <p className="text-sm text-[#E6EAF0] leading-relaxed">
                    {flyerCampaign.subtitle}
                  </p>

                  <ul className="space-y-1.5 text-xs text-white/95 pt-1">
                    {flyerCampaign.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#CEA663] shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-4 pt-4 border-t border-white/15 flex items-center justify-between gap-4">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-extrabold text-[#CEA663]">
                        {flyerCampaign.offer}
                      </p>
                      <p className="text-[11px] text-[#A3C7CF]">
                        Referral code:{" "}
                        <strong className="text-white font-mono">
                          {cleanCode || (cleanHandle ? `@${cleanHandle}` : "VACS")}
                        </strong>
                      </p>
                      <p className="text-[11px] font-mono text-white/90 break-all">
                        {getCampaignUrl(flyerCampaign)}
                      </p>
                    </div>
                    <div className="p-2 bg-white rounded-xl shrink-0">
                      <QRCodeSVG
                        value={getCampaignUrl(flyerCampaign)}
                        size={72}
                        level="M"
                        includeMargin={false}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-[#667085] text-center">
                Non-medical home care and caregiver training. VACS does not provide hospital diagnosis or prescriptions.
              </p>

              <div className="flex gap-2 print:hidden">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => copyText("flyer-link", getCampaignUrl(flyerCampaign))}
                  className="flex-1 h-11 rounded-xl text-xs font-bold gap-1.5"
                >
                  {copiedId === "flyer-link" ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedId === "flyer-link" ? "Link Copied" : "Copy Link"}</span>
                </Button>
                <Button
                  type="button"
                  variant="gold"
                  onClick={() => window.print()}
                  className="flex-1 h-11 rounded-xl text-xs font-bold gap-1.5"
                >
                  <Printer size={14} />
                  <span>Print / Save PDF</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
