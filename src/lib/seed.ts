import { db } from './firebase';
import { doc, setDoc } from 'firebase/firestore';

export async function seedDatabase() {
  try {
    // 1. Seed CMS Pages cleanly (preserving schema expected by public & admin CMS pages)
    await setDoc(doc(db, "cms", "branding"), {
      name: "Visiting Angels Caregivers Solutions",
      tagline: "Safe. Dignified. Accountable Home Care.",
      primaryColor: "#0B1D45",
      secondaryColor: "#C5A069"
    }, { merge: true });

    await setDoc(doc(db, "cms", "landing"), {
      hero_title: "Dignified Clinical Home Care",
      hero_subtitle: "Professional home care supervised by Registered Nurses, with verified caregivers and live family updates."
    }, { merge: true });

    await setDoc(doc(db, "cms", "about"), {
      title: "About Visiting Angels Caregivers Solutions",
      hero_title: "About Visiting Angels Caregivers Solutions",
      tagline: "Raising the Standard of Non-Medical & Nurse-Supervised Home Care",
      hero_subtitle: "Raising the Standard of Non-Medical & Nurse-Supervised Home Care",
      description: "VACS connects families with trained, background-verified caregivers supervised by experienced Registered Nurses across our branches.",
      missionText: "VACS connects families with trained, background-verified caregivers supervised by experienced Registered Nurses across our branches.",
      mission_statement: "To keep every loved one safe, respected, and cared for at home.",
      vision_statement: "A trusted care network in every neighborhood."
    }, { merge: true });

    await setDoc(doc(db, "cms", "services"), {
      items: [
        {
          id: "svc-companion",
          title: "Elderly Companion Care",
          category: "Daily Support",
          description: "Warm daily companionship, meal preparation, light housekeeping, and safe mobility support.",
          price: "₦180,000 / mo",
          features: ["Bathing & Grooming", "Meal Preparation", "Mobility Support", "Daily Family Updates"]
        },
        {
          id: "svc-rn-oversight",
          title: "Nurse-Supervised Recovery",
          category: "Clinical Oversight",
          description: "Dedicated caregiver visits guided by a Registered Nurse with daily health metric checks.",
          price: "₦280,000 / mo",
          features: ["RN Care Plan", "Vital Signs Tracking", "Medication Reminders", "Priority Escalation"]
        },
        {
          id: "svc-memory",
          title: "Dementia & Memory Care",
          category: "Specialized",
          description: "Structured routines and calm personal support for clients experiencing memory loss.",
          price: "₦320,000 / mo",
          features: ["Trained Specialists", "Routine Continuity", "Safety Monitoring", "25% Hospital Standby"]
        }
      ]
    }, { merge: true });

    await setDoc(doc(db, "cms", "plans"), {
      items: [
        {
          id: "plan-essential",
          name: "Essential Care",
          badge: "Day Support",
          price: "180000",
          description: "Daytime non-medical care support with live visit tracking.",
          features: ["8 Hours Daily Visit", "Verified Caregiver", "Digital Care Log", "RN Monthly Review"]
        },
        {
          id: "plan-premier",
          name: "Premier Clinical Shield",
          badge: "Most Popular",
          price: "280000",
          description: "Full daily home care with continuous RN supervision and hospital standby protection.",
          features: ["Dedicated Caregiver", "Weekly RN Review", "25% Hospital Standby Rate", "Live Vital Updates"]
        },
        {
          id: "plan-247",
          name: "24/7 Live-In Protection",
          badge: "Full Coverage",
          price: "420000",
          description: "Round-the-clock care coverage with two alternating certified specialists.",
          features: ["24/7 Continuous Coverage", "Dual Caregiver Team", "Priority Nurse Dispatch", "Family Ledger Access"]
        }
      ]
    }, { merge: true });

    await setDoc(doc(db, "cms", "faq"), {
      items: [
        {
          question: "How are VACS caregivers verified?",
          answer: "Every caregiver completes identity verification, guarantor checks, academy training, and care kit verification before client assignment."
        },
        {
          question: "What is the Hospital Standby Rate?",
          answer: "If a client is admitted to the hospital, families can activate Hospital Standby to drop ongoing billing to 25% while keeping their assigned caregiver reserved."
        },
        {
          question: "How do families monitor daily visits?",
          answer: "Families log into the Client Portal to view caregiver check-ins, health vitals, completed activities, and invoices in real time."
        }
      ]
    }, { merge: true });

    await setDoc(doc(db, "cms", "contact"), {
      phone: "+234 800 VACS CARE",
      email: "ops@vacscare.com",
      address: "Owerri & Lagos Regional Hubs, Nigeria",
      emergency: "+234 900 EMERGENCY"
    }, { merge: true });

    // 2. Seed Clients Collection (idempotent)
    const clients = [
      { id: "VAC-CL-101", fullName: "Chief Olumide", tier: "Tier 4 (Palliative)", status: "HOSPITALIZED", health: 15, branchId: "owerri" },
      { id: "VAC-CL-112", fullName: "Mrs. Adebayo", tier: "Tier 3 (Cognitive)", status: "ACTIVE", health: 85, branchId: "owerri" },
      { id: "VAC-CL-205", fullName: "Dr. Ibrahim", tier: "Tier 2 (Physical)", status: "ACTIVE", health: 92, branchId: "lagos" }
    ];

    for (const c of clients) {
      await setDoc(doc(db, "clients", c.id), c, { merge: true });
    }

    // 3. Seed Academy Exams
    const exams = [
      {
        id: "rule-1-timeliness",
        title: "Care Principle 1: Visit Timeliness & Check-In",
        description: "Accurate arrival windows, GPS verification, and notifying families before visit changes.",
        isPublished: true,
        passingScore: 80,
        questions: [
          {
            question: "What is the required first step when arriving at a client's home?",
            options: ["Wait until the visit ends", "Start the visit with Location Check in the Caregiver Portal", "Text from personal social media", "Ask the client to pay cash"],
            correct: 1
          },
          {
            question: "Why does VACS record exact visit check-in times?",
            options: ["To keep families informed and confirm reliable care", "Only for marketing", "To replace nurse reviews", "It is optional"],
            correct: 0
          }
        ]
      },
      {
        id: "rule-2-geofence",
        title: "Care Principle 2: Safe Access & Care Kit Readiness",
        description: "Preparing verified care equipment and following safety standards during every shift.",
        isPublished: true,
        passingScore: 80,
        questions: [
          {
            question: "What must be verified before starting specialized care visits?",
            options: ["Your Care Kit photo approval", "Your personal vacation calendar", "A paper receipt", "Nothing is required"],
            correct: 0
          },
          {
            question: "If a medical emergency happens during a visit, what should you use immediately?",
            options: ["Wait until next week", "The Emergency Report button in the Caregiver Portal", "Ignore it", "Delete the visit log"],
            correct: 1
          }
        ]
      },
      {
        id: "rule-3-privacy",
        title: "Care Principle 3: Client Privacy & Official Billing",
        description: "Protecting health data and keeping all billing exclusively within VACS.",
        isPublished: true,
        passingScore: 80,
        questions: [
          {
            question: "Where should client vital signs and daily activities be recorded?",
            options: ["In a personal notebook", "Only inside the secure VACS Daily Care Log", "On a public chat", "Nowhere"],
            correct: 1
          },
          {
            question: "Are caregivers allowed to accept private side payments from clients?",
            options: ["Yes, on weekends", "No, all payments must go through VACS", "Only in cash", "Only with verbal approval"],
            correct: 1
          }
        ]
      }
    ];

    for (const exam of exams) {
      await setDoc(doc(db, "exams", exam.id), exam, { merge: true });
    }

    // 4. Seed Templates, Assets & Global Settings
    await setDoc(doc(db, "templates", "caregiver_assignment"), {
      title: "Caregiver Assignment Notice",
      body: "You have been assigned to a new client care schedule. Please review the visit details in your Caregiver Portal."
    }, { merge: true });

    await setDoc(doc(db, "assets", "asset-hca-kit"), {
      name: "Standard VACS Care Kit #101",
      category: "Medical Kit",
      serialNumber: "VACS-KIT-101",
      status: "AVAILABLE",
      branchId: "owerri",
      updatedAt: new Date().toISOString()
    }, { merge: true });

    await setDoc(doc(db, "assets", "asset-rn-bag"), {
      name: "RN Clinical Oversight Bag #204",
      category: "RN Diagnostic",
      serialNumber: "VACS-RN-204",
      status: "DEPLOYED",
      branchId: "owerri",
      updatedAt: new Date().toISOString()
    }, { merge: true });

    await setDoc(doc(db, "settings", "global"), {
      paystackEnabled: true,
      flutterwaveEnabled: true,
      currency: "NGN",
      hospitalStandbyRatePercent: 25,
      updatedAt: new Date().toISOString()
    }, { merge: true });

    return true;
  } catch (error) {
    console.error("Seeding failed", error);
    return false;
  }
}
