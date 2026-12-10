import { db } from "./firebase";
import { doc, setDoc } from "firebase/firestore";
import { DEFAULT_RATE_CARD } from "./vacsTypes";

export async function seedDatabase() {
  try {
    // 1. Seed CMS Pages cleanly using canonical VACS Owerri HQ details and plain language
    await setDoc(
      doc(db, "cms", "branding"),
      {
        name: "Visiting Angels Caregivers Solutions",
        tagline: "Warm, nurse supervised home care for families across Nigeria.",
        primaryColor: "#212E61",
        secondaryColor: "#CEA663",
      },
      { merge: true }
    );

    await setDoc(
      doc(db, "cms", "landing"),
      {
        heroBadge: "Nurse Supervised Home Care",
        heroTitle: "",
        heroDescription:
          "VACS provides warm, nurse supervised home care across Nigeria. Stay safe and comfortable at home with trusted daily support.",
      },
      { merge: true }
    );

    await setDoc(
      doc(db, "cms", "about"),
      {
        title: "Warm, Trusted Home Care Across Nigeria",
        hero_title: "Warm, Trusted Home Care Across Nigeria",
        tagline: "The VACS Standard",
        hero_subtitle: "The VACS Standard",
        description:
          "Trained caregivers and Registered Nurses work together to keep your loved ones safe at home.",
        missionText:
          "Give every family peace of mind through kind, nurse supervised care at home.",
        mission_statement:
          "Give every family peace of mind through kind, nurse supervised care at home.",
        integrityText:
          "Every visit update and wellness reading is time-stamped and checked by a Registered Nurse.",
      },
      { merge: true }
    );

    const servicesList = [
      {
        id: "svc-companion",
        title: "Senior Companion Care",
        category: "Daily Support",
        desc: "Warm daily help with meals, friendly conversation, errands, and safe walks at home.",
        description:
          "Warm daily help with meals, friendly conversation, errands, and safe walks at home.",
        icon: "Users",
        price: "₦100,000 / mo",
        features: [
          "Meal Prep & Reheating",
          "Medication Reminders",
          "Guided Walks",
          "Light Housekeeping",
        ],
        status: true,
      },
      {
        id: "svc-comfort",
        title: "Home Return & Comfort Care",
        category: "Nurse Oversight",
        desc: "Helpful daily support after a hospital stay or sudden weakness at home.",
        description:
          "Helpful daily support after a hospital stay or sudden weakness at home.",
        icon: "Zap",
        price: "₦140,000 / mo",
        features: [
          "Safe Standing & Walking",
          "Daily Wellness Checks",
          "Bathing & Dressing",
          "Nurse Check In Summary",
        ],
        status: true,
      },
      {
        id: "svc-wellness",
        title: "Daily Wellness Checks",
        category: "Daily Tracking",
        desc: "Regular home checks for temperature, pulse, blood pressure, and blood sugar.",
        description:
          "Regular home checks for temperature, pulse, blood pressure, and blood sugar.",
        icon: "Activity",
        price: "₦185,000 / mo",
        features: [
          "Blood Sugar Tracking",
          "BP & Pulse Checks",
          "Appetite & Mood Notes",
          "Hospital Escalation",
        ],
        status: true,
      },
      {
        id: "svc-memory",
        title: "Memory & Routine Support",
        category: "Personal Care",
        desc: "Calm, gentle caregivers who guide daily routines and give family members rest.",
        description:
          "Calm, gentle caregivers who guide daily routines and give family members rest.",
        icon: "Shield",
        price: "₦240,000 / mo",
        features: [
          "Home Safety Checks",
          "Gentle Mind Activities",
          "Family Relief Support",
          "7-Day Caregiver Rotation",
        ],
        status: true,
      },
    ];

    await setDoc(
      doc(db, "cms", "services"),
      {
        list: servicesList,
        items: servicesList,
      },
      { merge: true }
    );

    const plansList = [
      {
        id: "plan-tier1",
        name: "Tier 1: Companionship & Errands",
        badge: "HCA I",
        price: "₦100,000",
        period: "per month base",
        desc: "Friendly visits, fresh meals, errands, and daily household check-ins.",
        description: "Friendly visits, fresh meals, errands, and daily household check-ins.",
        features: [
          "Verified Caregiver",
          "Meal & Med Reminders",
          "Digital Care Log",
          "Weekly Nurse Review",
        ],
        popular: false,
        status: true,
      },
      {
        id: "plan-tier2",
        name: "Tier 2: Assisted Daily Living",
        badge: "Most Chosen",
        price: "₦140,000",
        period: "per month base",
        desc: "Daytime hands-on support for bathing, safe walking, and daily wellness logs.",
        description:
          "Daytime hands-on support for bathing, safe walking, and daily wellness logs.",
        features: [
          "Safe Mobility Help",
          "Daily Temp, BP & SpO2 Logs",
          "RN Nurse Review",
          "Structured Shift Handovers",
        ],
        popular: true,
        status: true,
      },
      {
        id: "plan-tier5",
        name: "Tier 5: Call-In Standby & Urgent Home Respite",
        badge: "Live-In Standby",
        price: "₦25,000",
        period: "per month standby + ₦10,500/day active care",
        desc: "Stay independent with fast 2 to 4 hour caregiver arrival when needed.",
        description:
          "Stay independent with fast 2 to 4 hour caregiver arrival when needed.",
        features: [
          "2 to 4 Hour Dispatch",
          "7-Day Caregiver Rotation",
          "₦31.5k 3-Day / ₦70k Week / ₦140k 14-Day",
          "Preferred Hospital Escalation",
        ],
        popular: false,
        status: true,
      },
    ];

    await setDoc(
      doc(db, "cms", "plans"),
      {
        list: plansList,
        items: plansList,
      },
      { merge: true }
    );

    const faqList = [
      {
        question: "What is VACS and how does home care work?",
        answer:
          "Visiting Angels Caregivers Solutions (VACS) pairs trained non-medical caregivers with Registered Nurse supervision. Families receive daily activity notes, wellness readings, and quick escalation when needed.",
        category: "Care",
        sort_order: 1,
      },
      {
        question: "What care plans and rates does VACS offer in Nigeria?",
        answer:
          "VACS offers regular monthly non-medical home care across Tiers 1 to 4 (₦100,000 to ₦240,000 per month base rates), plus Tier 5 Call-In Standby & Urgent Home Respite (₦25,000 monthly standby retainer and ₦10,500 per day active 24-hour live-in care).",
        category: "Billing",
        sort_order: 2,
      },
      {
        question: "Do you give injections, IV drips, or hospital treatments?",
        answer:
          "No. VACS is strictly a non-medical home care service. Caregivers assist with bathing, meals, mobility, medication reminders, laundry, cleaning, and wellness readings. Urgent medical issues go straight to your Personal Nurse or Preferred Hospital.",
        category: "General",
        sort_order: 3,
      },
      {
        question: "How do you screen caregivers and handle 24-hour live-in rotation?",
        answer:
          "Every caregiver passes Nigerian identity verification (NIN, masked BVN, school credentials, bank account, and 2 verified guarantors) plus a Care Kit check. For 24-hour live-in care, VACS enforces a 7-day caregiver rotation.",
        category: "Standard",
        sort_order: 4,
      },
    ];

    await setDoc(
      doc(db, "cms", "faq"),
      {
        list: faqList,
        items: faqList,
      },
      { merge: true }
    );

    await setDoc(
      doc(db, "cms", "contact"),
      {
        phone: "+234 806 214 6613",
        email: "info@visitingangels.com.ng",
        address: "Owerri, Imo State, Nigeria",
        emergency: "+234 806 214 6613",
      },
      { merge: true }
    );

    await setDoc(doc(db, "cms", "rate_card"), DEFAULT_RATE_CARD, { merge: true });

    // 2. Seed Clients Collection (idempotent)
    const clients = [
      { id: "VAC-CL-101", fullName: "Chief Olumide", tier: "Tier 4 (24/7 Live-In)", status: "HOSPITALIZED", health: 15, branchId: "owerri" },
      { id: "VAC-CL-112", fullName: "Mrs. Adebayo", tier: "Tier 3 (Intensive Care)", status: "ACTIVE", health: 85, branchId: "owerri" },
      { id: "VAC-CL-205", fullName: "Dr. Ibrahim", tier: "Tier 2 (Assisted Living)", status: "ACTIVE", health: 92, branchId: "owerri" },
    ];

    for (const c of clients) {
      await setDoc(doc(db, "clients", c.id), c, { merge: true });
    }

    // 3. Seed Academy Exams
    const exams = [
      {
        id: "rule-1-timeliness",
        title: "Care Principle 1: Visit Timeliness & Check-In",
        description: "Accurate arrival windows, location check-in, and notifying families before visit changes.",
        isPublished: true,
        passingScore: 80,
        questions: [
          {
            question: "What is the required first step when arriving at a client's home?",
            options: [
              "Wait until the visit ends",
              "Start the visit with Location Check in the Caregiver Portal",
              "Text from personal social media",
              "Ask the client to pay cash",
            ],
            correct: 1,
          },
          {
            question: "Why does VACS record exact visit check-in times?",
            options: [
              "To keep families informed and confirm reliable care",
              "Only for marketing",
              "To replace nurse reviews",
              "It is optional",
            ],
            correct: 0,
          },
        ],
      },
      {
        id: "rule-2-geofence",
        title: "Care Principle 2: Safe Access & Care Kit Readiness",
        description: "Preparing verified care equipment and following safety standards during every shift.",
        isPublished: true,
        passingScore: 80,
        questions: [
          {
            question: "What must be verified before starting personal care visits?",
            options: [
              "Your Care Kit photo approval",
              "Your personal vacation calendar",
              "A paper receipt",
              "Nothing is required",
            ],
            correct: 0,
          },
          {
            question: "If a medical emergency happens during a visit, what should you use immediately?",
            options: [
              "Wait until next week",
              "The Emergency Report button in the Caregiver Portal",
              "Ignore it",
              "Delete the visit log",
            ],
            correct: 1,
          },
        ],
      },
      {
        id: "rule-3-privacy",
        title: "Care Principle 3: Client Privacy & Official Billing",
        description: "Protecting health data and keeping all billing exclusively within VACS.",
        isPublished: true,
        passingScore: 80,
        questions: [
          {
            question: "Where should client wellness readings and daily activities be recorded?",
            options: [
              "In a personal notebook",
              "Only inside the secure VACS Daily Care Log",
              "On a public chat",
              "Nowhere",
            ],
            correct: 1,
          },
          {
            question: "Are caregivers allowed to accept private side payments from clients?",
            options: [
              "Yes, on weekends",
              "No, all payments must go through VACS",
              "Only in cash",
              "Only with verbal approval",
            ],
            correct: 1,
          },
        ],
      },
    ];

    for (const exam of exams) {
      await setDoc(doc(db, "exams", exam.id), exam, { merge: true });
    }

    // 4. Seed Templates, Assets & Global Settings
    await setDoc(
      doc(db, "templates", "caregiver_assignment"),
      {
        title: "Caregiver Assignment Notice",
        subject: "Caregiver Assignment Notice",
        body: "You have been assigned to a new client care schedule. Please review the visit details in your Caregiver Portal.",
      },
      { merge: true }
    );

    await setDoc(
      doc(db, "assets", "asset-hca-kit"),
      {
        name: "Standard VACS Care Kit #101",
        category: "Care Kit",
        serialNumber: "VACS-KIT-101",
        status: "AVAILABLE",
        branchId: "owerri",
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    await setDoc(
      doc(db, "assets", "asset-rn-bag"),
      {
        name: "RN Wellness Check Kit #204",
        category: "RN Care Bag",
        serialNumber: "VACS-RN-204",
        status: "DEPLOYED",
        branchId: "owerri",
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    await setDoc(
      doc(db, "settings", "global"),
      {
        paystackEnabled: true,
        flutterwaveEnabled: true,
        currency: "NGN",
        hospitalStandbyRatePercent: 25,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    return true;
  } catch (error) {
    console.error("Seeding failed", error);
    return false;
  }
}
