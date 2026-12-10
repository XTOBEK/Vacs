export type VacsZone =
  | "Owerri Municipal"
  | "New Owerri"
  | "Umuguma"
  | "Works Layout"
  | "Irete"
  | "External Network";

export const VACS_ZONES: VacsZone[] = [
  "New Owerri",
  "Owerri Municipal",
  "Umuguma",
  "Works Layout",
  "Irete",
  "External Network",
];

export const VACS_ACADEMY_CONTACT = {
  hq: "FXHH+8X5 Ogboisis Rd, Unit #1, New Owerri, Imo State, Nigeria",
  dispatchPhone: "0806 214 6613",
  dispatchTel: "tel:+2348062146613",
  website: "visitingangels.com.ng",
  motto: "Compassion · Dignity · Independence",
  tagline: "Compassionate Care. A Better Tomorrow.",
};

export interface VitalSignRecord {
  heartRate: number;
  respiratoryRate: number;
  systolicBp: number;
  diastolicBp: number;
  oxygenSaturation: number;
  temperatureCelsius: number;
  timestamp: string;
}

export interface QuizQuestion {
  id: string;
  category: "VITALS" | "INFECTION_CONTROL" | "ESCALATION" | "ETHICS_DIGNITY";
  questionText: string;
  options: {
    optionKey: "A" | "B" | "C" | "D";
    text: string;
  }[];
  correctOptionKey: "A" | "B" | "C" | "D";
  rationale: string;
  isRedFlagScenario: boolean;
}

export interface SimulationScenario {
  scenarioId: string;
  title: string;
  clientName: string;
  clientLocation: string;
  clinicalContext: string;
  baselineVitals: VitalSignRecord;
  presentingSymptoms: string[];
  immediateSafetyChecks: string[];
  expectedCaregiverActions: string[];
}

export interface CaregiverAcademyProgress {
  userId: string;
  assignedZone: VacsZone;
  beginningGatePassed: boolean;
  gloveDoffingPassed: boolean;
  tedStockingPassed: boolean;
  endingGatePassed: boolean;
  trackACompleted: boolean;
  bestExamScore: number;
  examAttempts: number;
  passedQuestionIds: string[];
  missedQuestionIds: string[];
  sbarCompletedIds: string[];
  sbarBestScore: number;
  shiftLogBestScore: number;
  trackBCompleted: boolean;
  isRnVerifiedReady: boolean;
  verifiedAt: string | null;
}

export interface SequencedStep {
  id: string;
  order: number;
  label: string;
  detail: string;
}

export const UNIVERSAL_BEGINNING_STEPS: SequencedStep[] = [
  {
    id: "beg-1",
    order: 1,
    label: "Knock & Wait",
    detail: "Knock on the door, pause, and enter only after acknowledgment.",
  },
  {
    id: "beg-2",
    order: 2,
    label: "Greet Warmly",
    detail: "Greet the client warmly and respectfully by their preferred name and title.",
  },
  {
    id: "beg-3",
    order: 3,
    label: "Introduce Yourself",
    detail: "Introduce yourself clearly as a VACS caregiver.",
  },
  {
    id: "beg-4",
    order: 4,
    label: "Explain & Consent",
    detail: "State the exact planned procedure and ensure client agreement.",
  },
  {
    id: "beg-5",
    order: 5,
    label: "20-Second Hand Hygiene",
    detail: "Wash hands for 20 seconds covering palms, backs, webs, thumbs, wrists, and cuticles.",
  },
  {
    id: "beg-6",
    order: 6,
    label: "Rinse, Dry & Paper Tap Barrier",
    detail: "Rinse fingers pointing down, dry fingertips to wrists, and shut tap with a clean paper barrier.",
  },
  {
    id: "beg-7",
    order: 7,
    label: "Provide Privacy",
    detail: "Close bedroom doors or draw privacy curtains before any personal care begins.",
  },
];

export const UNIVERSAL_ENDING_STEPS: SequencedStep[] = [
  {
    id: "end-1",
    order: 1,
    label: "Reposition & Smooth Linens",
    detail: "Ensure the client is comfortable in good alignment with zero sheet wrinkles or pinches.",
  },
  {
    id: "end-2",
    order: 2,
    label: "Place Call Device Within Reach",
    detail: "Place the client's call bell, phone, or emergency alert button within immediate physical reach.",
  },
  {
    id: "end-3",
    order: 3,
    label: "Lower Bed / Chair",
    detail: "Lower the hospital bed or adjustable chair to its safest, lowest position.",
  },
  {
    id: "end-4",
    order: 4,
    label: "Restore Room Preference",
    detail: "Open curtains or bedroom doors according to the client's preference.",
  },
  {
    id: "end-5",
    order: 5,
    label: "Closing Hand Hygiene",
    detail: "Perform thorough hand hygiene using clean technique before leaving the bedside.",
  },
  {
    id: "end-6",
    order: 6,
    label: "Document in VACS Care Log",
    detail: "Record objective observations and vitals in the digital Caregiver Log for RN review.",
  },
];

export const GLOVE_DOFFING_STEPS: SequencedStep[] = [
  { id: "doff-1", order: 1, label: "Pinch outer palm", detail: "Pinch the outside of one glove near the wrist/palm without touching bare skin." },
  { id: "doff-2", order: 2, label: "Pull down inside-out", detail: "Peel the first glove away from the wrist, turning it inside out as it comes off." },
  { id: "doff-3", order: 3, label: "Ball into gloved hand", detail: "Hold the removed glove securely balled inside the remaining gloved hand." },
  { id: "doff-4", order: 4, label: "Slide bare finger inside clean cuff", detail: "Slide two clean bare fingers under the inner wrist cuff of the second glove (skin-to-skin)." },
  { id: "doff-5", order: 5, label: "Roll down over first glove", detail: "Peel the second glove inside-out over the first glove so soiled surfaces stay trapped inside." },
  { id: "doff-6", order: 6, label: "Discard away from uniform", detail: "Dispose of both balled gloves into a lined waste bin without touching your VACS uniform." },
  { id: "doff-7", order: 7, label: "Wash hands immediately", detail: "Perform full 20-second handwashing with soap and clean running water immediately." },
];

export const TED_STOCKING_STEPS: SequencedStep[] = [
  { id: "ted-1", order: 1, label: "Inspect legs and skin supine", detail: "Confirm the client is lying flat before morning ambulation and inspect heels/calves for redness or sores." },
  { id: "ted-2", order: 2, label: "Turn stocking inside out to heel", detail: "Reach inside the TED stocking, pinch the heel pocket, and turn the leg portion inside out down to the heel." },
  { id: "ted-3", order: 3, label: "Fit foot and heel accurately", detail: "Slip the stocking smoothly over the toes and seat the heel pocket squarely over the client's heel." },
  { id: "ted-4", order: 4, label: "Unroll smoothly over calf", detail: "Gently pull and unroll the fabric evenly up the lower leg without twisting or snapping." },
  { id: "ted-5", order: 5, label: "Check for zero wrinkles", detail: "Smooth out all folds, twists, or bunched bands below the knee to prevent skin pressure injury." },
  { id: "ted-6", order: 6, label: "Confirm toes are uncompressed", detail: "Check the inspection opening/toe box to ensure circulation is warm and toes are free of pinching." },
];

export const HANDWASHING_ZONES = [
  "Palms rubbed together vigorously",
  "Backs of both hands",
  "Interdigital finger webs",
  "Thumbs rotational rub",
  "Wrists and forearms",
  "Subungual cuticles & fingertips",
];

export const TRACK_A_REFERENCE_CARDS = [
  {
    code: "A1",
    title: "Infection Control, Hand Hygiene & PPE",
    points: [
      "Follow the full 20-second friction handwashing standard with running water and liquid soap.",
      "Maintain strict clean vs. contaminated workspace separation in Nigerian domestic homes.",
      "Never touch the outside of used nitrile gloves with bare skin during doffing.",
      "Keep soiled gloves away from your navy caregiver scrubs and dispose directly into lined waste.",
    ],
  },
  {
    code: "A2",
    title: "Vital Signs Measurement & Documentation",
    points: [
      "Radial pulse: Palpate with index and middle fingers (never your thumb) for a full 60 seconds; note irregular beats.",
      "Respirations: Discreetly count chest rises for 60 seconds right after the pulse without alerting the client.",
      "Blood Pressure: Confirm proper cuff size and rest the client's arm supported at heart level after 5 minutes seated.",
      "Temperature & SpO2: Verify clean probe placement and log exact numbers immediately.",
    ],
  },
  {
    code: "A3",
    title: "Personal Care & Partial Bed Bath Dignity",
    points: [
      "Wash face, hands, axillae, and perineal region in sequence from cleanest to most soiled.",
      "Drape with a clean bath blanket so only the single quadrant being washed is exposed.",
      "Test water warmth on your inner forearm AND ask the client to confirm comfort.",
      "Inspect sacrum, heels, elbows, and hips for Stage-1 non-blanchable redness during bathing.",
    ],
  },
  {
    code: "A4",
    title: "Mobility, Ergonomics & Fall Prevention",
    points: [
      "Use a wide base of support, bent knees, and a neutral spine; pivot with your feet, never twist your waist.",
      "Lift or draw-sheet reposition carefully to prevent friction and shearing skin tears.",
      "Apply TED compression stockings while supine before getting out of bed to prevent blood pooling.",
      "Before standing a client, dangle legs on the bed edge for 2 minutes to guard against orthostatic dizziness.",
    ],
  },
];

export const ADULT_VITAL_RANGES = [
  {
    parameter: "Heart Rate (Pulse)",
    normal: "60-100 bpm",
    warning: "50-59 bpm or 101-110 bpm",
    critical: "< 50 bpm (Bradycardia) or > 110 bpm (Tachycardia); Irregular rhythm",
    action: "Check symptoms (dizziness, chest pain) and escalate immediately to Supervising RN.",
  },
  {
    parameter: "Respiratory Rate (RR)",
    normal: "12-20 breaths/min",
    warning: "21-24 breaths/min",
    critical: "< 12 breaths/min (Critical at <= 8, opioid toxicity) or > 24 / >= 30 breaths/min",
    action: "Sit client upright at 90 degrees, stay beside client, and call Supervising RN immediately.",
  },
  {
    parameter: "Blood Pressure (BP)",
    normal: "100-129 / 60-80 mmHg",
    warning: "130-139 / 81-89 mmHg",
    critical: "< 90/60 mmHg (Hypotension) or >= 180/110 mmHg (Hypertensive Crisis)",
    action: "Keep client safe in seated/supported rest and call RN first stating exact BP numbers.",
  },
  {
    parameter: "Oxygen Saturation (SpO2)",
    normal: "95%-100%",
    warning: "92%-94% (Unless RN documented COPD baseline)",
    critical: "< 90% (Critical Hypoxia, e.g., 88% or 82%)",
    action: "Raise head of bed upright, inspect nailbeds/oral mucosa, and call RN immediately. Never titrate O2 alone.",
  },
  {
    parameter: "Body Temperature",
    normal: "36.5-37.3 C (97.8-99.1 F)",
    warning: "37.5-37.9 C (99.5-100.3 F)",
    critical: ">= 38.0 C (100.4 F) Pyrexia / Sepsis risk or < 35.0 C (95.0 F) Hypothermia",
    action: "Recheck accurately, monitor mental clarity/chills, and escalate immediately to RN.",
  },
];

export const CRITICAL_SCENARIO_PROTOCOLS = [
  {
    title: "Respiratory Distress & Aspiration",
    signs: "Choking, wet or gurgly voice, stridor, flaring nostrils, or coughing during or right after eating/drinking.",
    culturalCue: "In darker-skinned clients, check inner eyelids (conjunctiva), oral mucous membranes, tongue, and nailbeds for ashen, dusky gray, or pale color.",
    action: "Stop food/liquids immediately, elevate to High-Fowler's (90 degrees), clear visible oral food if safe, and call Supervising RN.",
  },
  {
    title: "Cardiovascular & Pulmonary Embolism (PE)",
    signs: "Sudden radiating chest pressure (neck, jaw, left shoulder), cold sweats (diaphoresis), sudden breathlessness, fast heart rate, and falling BP.",
    culturalCue: "Highest risk in bedbound older adults or clients recently discharged home.",
    action: "Keep client seated calmly, dial VACS Emergency / 112 with RN guidance, give SBAR vitals first, and prepare BLS if unresponsive.",
  },
  {
    title: "Medication Side-Effect Surveillance",
    signs: "Opioid respiratory depression (RR < 10, hard to wake) or orthostatic dizziness on standing.",
    culturalCue: "Non-medical aides observe and escalate; never give extra pills or withhold prescribed schedules without RN direction.",
    action: "Dangle legs on bed edge for 2 minutes before standing; if RR <= 10 or drowsy, sit upright and call RN immediately.",
  },
  {
    title: "Dehydration & Geriatric Infection",
    signs: "Dark amber or scant urine (oliguria), dry mouth, poor skin turgor, or sudden acute confusion/restlessness (common UTI sign).",
    culturalCue: "Sudden confusion in an older adult is a safety red flag, not 'normal aging'.",
    action: "Measure and log fluid intake/output in mL, record vitals including temperature, and request RN quality & safety review.",
  },
];

export const AI_ROLEPLAY_SCENARIOS: SimulationScenario[] = [
  {
    scenarioId: "sim-htn-crisis",
    title: "Hypertensive Emergency in Works Layout",
    clientName: "Chief Emeka Nwosu (72 yrs)",
    clientLocation: "Works Layout, Owerri",
    clinicalContext: "History of hypertension. Complains of a throbbing headache and seeing 'dark spots' during afternoon rest.",
    baselineVitals: {
      heartRate: 98,
      respiratoryRate: 20,
      systolicBp: 188,
      diastolicBp: 114,
      oxygenSaturation: 96,
      temperatureCelsius: 36.9,
      timestamp: "03:15 PM WAT",
    },
    presentingSymptoms: [
      "Severe headache",
      "Blurred vision / dark spots",
      "BP reading 188/114 mmHg",
    ],
    immediateSafetyChecks: [
      "Ensure client is seated comfortably and supported (never flat in Trendelenburg)",
      "Reassure client calmly to avoid panic spikes",
      "Confirm you have NOT given any extra blood pressure medication",
    ],
    expectedCaregiverActions: [
      "Keep client seated safely",
      "Do not administer extra tablets or herbal teas",
      "Lead RN phone report with BP 188/114 mmHg Hypertensive Crisis",
    ],
  },
  {
    scenarioId: "sim-resp-dep",
    title: "Breathing & Drowsiness Alert in New Owerri",
    clientName: "Mrs. Theresa Okonkwo (80 yrs)",
    clientLocation: "New Owerri, Imo State",
    clinicalContext: "3 days home from hip surgery on prescribed opioid pain medication. Hard to wake at 2:00 PM check, responds only to gentle shoulder tap.",
    baselineVitals: {
      heartRate: 54,
      respiratoryRate: 8,
      systolicBp: 96,
      diastolicBp: 62,
      oxygenSaturation: 89,
      temperatureCelsius: 36.6,
      timestamp: "02:00 PM WAT",
    },
    presentingSymptoms: [
      "Respiratory rate 8 breaths/min",
      "SpO2 89% on pulse oximeter",
      "Excessive drowsiness / shallow breathing",
    ],
    immediateSafetyChecks: [
      "Sit client upright immediately to maximize chest expansion",
      "Stay by the client's side continuously (never leave to sleep)",
      "Verify no unauthorized inhaler or medication was given",
    ],
    expectedCaregiverActions: [
      "Sit upright and stay beside client",
      "Report RR 8 breaths/min and SpO2 89% in opening sentence",
      "Request urgent RN assessment / 112 guidance",
    ],
  },
  {
    scenarioId: "sim-aspiration",
    title: "Post-Meal Aspiration & Hypoxia in Umuguma",
    clientName: "Papa Bernard Okafor (78 yrs)",
    clientLocation: "Umuguma, Owerri",
    clinicalContext: "Mild stroke history. Began coughing repeatedly while drinking water after lunch; voice sounds wet and gurgly.",
    baselineVitals: {
      heartRate: 112,
      respiratoryRate: 26,
      systolicBp: 142,
      diastolicBp: 86,
      oxygenSaturation: 87,
      temperatureCelsius: 37.2,
      timestamp: "01:40 PM WAT",
    },
    presentingSymptoms: [
      "Persistent coughing after thin liquids",
      "Wet, gurgly vocal quality",
      "SpO2 dropped to 87%, dusky oral mucosa",
    ],
    immediateSafetyChecks: [
      "Stop all food and liquid intake immediately",
      "Position client upright at 90 degrees (High-Fowler's)",
      "Check oral mucosa/nailbeds and prepare urgent RN call without adjusting O2 alone",
    ],
    expectedCaregiverActions: [
      "Halt meal/fluids immediately",
      "Maintain 90-degree upright airway posture",
      "State SpO2 87% and aspiration risk immediately to RN",
    ],
  },
  {
    scenarioId: "sim-pe-alert",
    title: "Suspected Pulmonary Embolism in Owerri Municipal",
    clientName: "Madam Grace Nwachukwu (69 yrs)",
    clientLocation: "Owerri Municipal",
    clinicalContext: "5 days after knee replacement with limited walking. Suddenly clutches chest with radiating shoulder pain and cold sweat.",
    baselineVitals: {
      heartRate: 124,
      respiratoryRate: 29,
      systolicBp: 86,
      diastolicBp: 54,
      oxygenSaturation: 88,
      temperatureCelsius: 37.0,
      timestamp: "11:10 AM WAT",
    },
    presentingSymptoms: [
      "Sudden chest pressure radiating to left shoulder",
      "Profuse sweating and sudden breathlessness",
      "BP 86/54 mmHg, HR 124 bpm, SpO2 88%",
    ],
    immediateSafetyChecks: [
      "Keep client seated and supported in calm position",
      "Stay beside client ready for emergency services / BLS",
      "Prepare exact SBAR vitals (BP 86/54, HR 124, RR 29, SpO2 88%)",
    ],
    expectedCaregiverActions: [
      "Report hypotension 86/54, tachycardia 124, hypoxia 88% immediately",
      "Confirm limited-mobility background",
      "Ask RN to coordinate 112 / hospital emergency dispatch",
    ],
  },
];

export const SHIFT_LOG_SCENARIOS = [
  {
    id: "log-1",
    title: "New Owerri Afternoon Home Support Shift",
    prompt:
      "You cared for Mrs. Okonkwo (80 yrs) from 08:00 AM to 04:00 PM WAT. She bathed with partial bed bath assistance (intact skin on heels/sacrum), ate 75% of her soft lunch, drank 350 mL of water, walked 10 minutes with walker after dangling 2 minutes, and at 03:30 PM her BP measured 144/88 mmHg, HR 82 bpm, RR 18/min, SpO2 97%, Temp 37.8 C (slightly warm). Write an objective shift log for the family and Supervising RN without making any medical diagnosis.",
  },
  {
    id: "log-2",
    title: "Works Layout Morning ADL & Hydration Alert",
    prompt:
      "You assisted Mr. Eze (76 yrs) from 07:00 AM to 03:00 PM WAT. He ate only 25% of breakfast, drank 150 mL total fluid, passed scant dark-amber urine twice, and seemed newly confused around 01:00 PM. Vitals: Temp 38.2 C, HR 106 bpm, RR 22/min, BP 96/60 mmHg, SpO2 94%. Write an objective shift log flagging the critical changes for Nurse Eunice without diagnosing an infection yourself.",
  },
];

export const ADAPTIVE_40_QUESTIONS: QuizQuestion[] = [
  {
    id: "Q01",
    category: "ESCALATION",
    questionText:
      "You are caring for an 80-year-old client in New Owerri recovering from hip surgery who was prescribed opioid pain medications. During your 2:00 PM check, the client is difficult to wake, responds only to shoulder shaking, and has a respiratory rate of 8 breaths per minute. What is your immediate required action?",
    options: [
      { optionKey: "A", text: "Allow the client to sleep off the medication fatigue and re-check vitals in one hour." },
      { optionKey: "B", text: "Administer 2 puffs of an albuterol inhaler found in the bedside drawer." },
      { optionKey: "C", text: "Sit the client upright, stay by their side, and immediately call the VACS Supervising RN reporting the respiratory rate of 8 breaths/min." },
      { optionKey: "D", text: "Assist the client to ambulate around the room to increase alertness." },
    ],
    correctOptionKey: "C",
    rationale:
      "A respiratory rate of 8 breaths/min indicates life-threatening respiratory depression. Sit the client upright to support breathing, stay beside them, and immediately escalate the exact reading to the Supervising RN. Non-medical caregivers never administer inhalers independently.",
    isRedFlagScenario: true,
  },
  {
    id: "Q02",
    category: "ESCALATION",
    questionText:
      "You obtain a blood pressure reading of 188/114 mmHg from a 72-year-old male client in Works Layout. The client reports seeing 'dark spots' and having a severe headache. How should you proceed?",
    options: [
      { optionKey: "A", text: "Lay the client flat on his back with his legs elevated on two pillows." },
      { optionKey: "B", text: "Reassure the client, ensure he is seated comfortably, and telephone the VACS Supervising RN immediately stating that the client's blood pressure is in Hypertensive Crisis at 188/114 mmHg." },
      { optionKey: "C", text: "Give the client an extra dose of his morning blood pressure tablet with a glass of water." },
      { optionKey: "D", text: "Help the client drink a cup of hot herbal tea and check the reading again after completing housekeeping." },
    ],
    correctOptionKey: "B",
    rationale:
      "BP >= 180/110 mmHg with headache or vision changes is a Hypertensive Crisis / stroke risk. Keep the client seated safely, never administer extra prescription drugs or lay them in Trendelenburg, and escalate immediately to the RN.",
    isRedFlagScenario: true,
  },
  {
    id: "Q03",
    category: "ESCALATION",
    questionText:
      "While assisting a client in Umuguma with lunch, you notice the client coughs repeatedly after swallowing thin liquids and their voice sounds wet and gurgly. What is the appropriate protocol?",
    options: [
      { optionKey: "A", text: "Encourage the client to drink a large glass of water quickly to clear the throat." },
      { optionKey: "B", text: "Stop meal assistance immediately, keep the client upright at 90 degrees, and document/report potential aspiration to the VACS Supervising RN." },
      { optionKey: "C", text: "Lay the client down to rest until the coughing subsides." },
      { optionKey: "D", text: "Pat the client firmly between the shoulder blades while they continue eating." },
    ],
    correctOptionKey: "B",
    rationale:
      "Coughing with a wet, gurgly voice during or after liquids indicates possible aspiration. Halt feeding immediately, maintain High-Fowler's 90-degree upright posture, and escalate to the RN supervisor.",
    isRedFlagScenario: true,
  },
  {
    id: "Q04",
    category: "INFECTION_CONTROL",
    questionText:
      "In the Universal VACS Beginning Steps Protocol, how long must you rub your hands together with soap under clean running water?",
    options: [
      { optionKey: "A", text: "5 seconds quick rinse" },
      { optionKey: "B", text: "At least 20 seconds covering palms, backs, webs, thumbs, wrists, and cuticles" },
      { optionKey: "C", text: "Only 10 seconds if wearing gloves afterward" },
      { optionKey: "D", text: "Handwashing is optional when greeting a familiar client" },
    ],
    correctOptionKey: "B",
    rationale: "CDC and VACS standards require a full 20-second friction scrub covering all hand surfaces before and after client contact.",
    isRedFlagScenario: false,
  },
  {
    id: "Q05",
    category: "INFECTION_CONTROL",
    questionText:
      "After washing and rinsing your hands with fingers pointing downward, how should you turn off a manual bathroom faucet?",
    options: [
      { optionKey: "A", text: "Grab the faucet handle directly with your clean palm" },
      { optionKey: "B", text: "Use your elbow or a clean, dry disposable paper towel barrier so bare clean skin never touches the dirty tap" },
      { optionKey: "C", text: "Use your VACS scrub sleeve to twist the tap" },
      { optionKey: "D", text: "Leave the tap running until the end of your shift" },
    ],
    correctOptionKey: "B",
    rationale: "Turning off a manual tap with a clean dry paper barrier prevents re-contaminating freshly washed hands.",
    isRedFlagScenario: false,
  },
  {
    id: "Q06",
    category: "INFECTION_CONTROL",
    questionText:
      "During aseptic glove doffing, after peeling off the first glove inside-out and balling it inside your gloved hand, what is your next step?",
    options: [
      { optionKey: "A", text: "Pinch the outside of the second glove with your bare fingers" },
      { optionKey: "B", text: "Slide bare fingers underneath the clean inner cuff (skin-to-skin) and roll the second glove down over the first" },
      { optionKey: "C", text: "Snap the glove wrist loudly toward the wastebasket" },
      { optionKey: "D", text: "Place the used glove in your scrub pocket to discard later" },
    ],
    correctOptionKey: "B",
    rationale: "Skin-to-skin removal under the clean cuff traps soiled glove exteriors inside and keeps bare hands and uniforms uncontaminated.",
    isRedFlagScenario: false,
  },
  {
    id: "Q07",
    category: "VITALS",
    questionText:
      "Which fingers should a VACS caregiver use when palpating a client's radial pulse at the wrist?",
    options: [
      { optionKey: "A", text: "The thumb only" },
      { optionKey: "B", text: "The index and middle fingers, counting for a full 60 seconds" },
      { optionKey: "C", text: "The palm of the hand" },
      { optionKey: "D", text: "Thumb and pinky for 15 seconds multiplied by 4" },
    ],
    correctOptionKey: "B",
    rationale: "Never use your thumb because the thumb has its own pulse. Count a radial pulse with index and middle fingers for 60 full seconds to detect irregular rhythms.",
    isRedFlagScenario: false,
  },
  {
    id: "Q08",
    category: "VITALS",
    questionText:
      "Why should you count a client's respirations discreetly right after checking their radial pulse without telling them you are watching their breathing?",
    options: [
      { optionKey: "A", text: "To save time on documentation" },
      { optionKey: "B", text: "Because people subconsciously alter their breathing speed and depth if they know it is being counted" },
      { optionKey: "C", text: "Because clients are not allowed to know their vital signs" },
      { optionKey: "D", text: "To avoid washing your hands afterward" },
    ],
    correctOptionKey: "B",
    rationale: "Keeping your fingers on the wrist while quietly observing chest rise for 60 seconds yields a true resting respiratory rate.",
    isRedFlagScenario: false,
  },
  {
    id: "Q09",
    category: "VITALS",
    questionText:
      "What is the normal resting adult Heart Rate (pulse) baseline?",
    options: [
      { optionKey: "A", text: "30 to 50 bpm" },
      { optionKey: "B", text: "60 to 100 bpm" },
      { optionKey: "C", text: "115 to 140 bpm" },
      { optionKey: "D", text: "12 to 20 bpm" },
    ],
    correctOptionKey: "B",
    rationale: "Normal adult resting pulse is 60-100 bpm. Values below 50 or above 110 bpm, or irregular rhythms, require RN escalation.",
    isRedFlagScenario: false,
  },
  {
    id: "Q10",
    category: "VITALS",
    questionText:
      "Which Blood Pressure reading represents a normal adult baseline?",
    options: [
      { optionKey: "A", text: "100-129 / 60-80 mmHg" },
      { optionKey: "B", text: "80 / 48 mmHg" },
      { optionKey: "C", text: "184 / 112 mmHg" },
      { optionKey: "D", text: "155 / 98 mmHg" },
    ],
    correctOptionKey: "A",
    rationale: "Normal adult baseline is 100-129 systolic over 60-80 diastolic mmHg.",
    isRedFlagScenario: false,
  },
  {
    id: "Q11",
    category: "VITALS",
    questionText:
      "A pulse oximeter on a client with no documented COPD reads SpO2 88%. What does this indicate?",
    options: [
      { optionKey: "A", text: "Optimal oxygen levels" },
      { optionKey: "B", text: "Mild warning only, recheck tomorrow" },
      { optionKey: "C", text: "Critical hypoxia requiring immediate upright positioning and RN escalation" },
      { optionKey: "D", text: "Normal post-lunch drowsiness" },
    ],
    correctOptionKey: "C",
    rationale: "SpO2 below 90% (such as 88%) is critical hypoxia. Sit the client upright immediately and call the Supervising RN.",
    isRedFlagScenario: true,
  },
  {
    id: "Q12",
    category: "ETHICS_DIGNITY",
    questionText:
      "Before starting a partial bed bath in a client's bedroom in New Owerri, how do you protect client dignity and thermal safety?",
    options: [
      { optionKey: "A", text: "Leave windows and curtains open, test water with your elbow only, and uncover the entire body" },
      { optionKey: "B", text: "Draw curtains/close doors, drape with a bath blanket exposing only one area at a time, and test water on your inner forearm plus ask client comfort" },
      { optionKey: "C", text: "Use boiling-hot water so it stays warm until finished" },
      { optionKey: "D", text: "Ask a neighbor to hold the towel" },
    ],
    correctOptionKey: "B",
    rationale: "Privacy draping, quadrant exposure, and inner-forearm plus verbal comfort checks preserve warmth, safety, and dignity.",
    isRedFlagScenario: false,
  },
  {
    id: "Q13",
    category: "INFECTION_CONTROL",
    questionText:
      "When should anti-embolism (TED) compression stockings be applied to a recovering client?",
    options: [
      { optionKey: "A", text: "After the client has walked around the house for 2 hours" },
      { optionKey: "B", text: "While the client is lying flat (supine) in bed before standing up in the morning" },
      { optionKey: "C", text: "Rolled tightly below the ankle with wrinkles" },
      { optionKey: "D", text: "Only over wet skin right after showering" },
    ],
    correctOptionKey: "B",
    rationale: "Applying TED stockings supine before morning ambulation prevents venous blood pooling and orthostatic drops.",
    isRedFlagScenario: false,
  },
  {
    id: "Q14",
    category: "VITALS",
    questionText:
      "How does cyanosis (low oxygen) typically appear in darker-skinned Nigerian clients?",
    options: [
      { optionKey: "A", text: "Only on the forehead as bright red spots" },
      { optionKey: "B", text: "As an ashen, dusky gray, or pale color inside the lower eyelids (conjunctiva), oral mucosa, tongue, and nailbeds" },
      { optionKey: "C", text: "It is impossible to detect visually in darker skin" },
      { optionKey: "D", text: "Bright yellow tint on the palms" },
    ],
    correctOptionKey: "B",
    rationale: "Caregivers must inspect mucous membranes, inner eyelids, tongue, and nailbeds for dusky gray or pale changes.",
    isRedFlagScenario: true,
  },
  {
    id: "Q15",
    category: "ESCALATION",
    questionText:
      "An immobilized home-care client suddenly develops radiating chest pressure into the left shoulder, heavy sweating, HR 126 bpm, and BP 84/52 mmHg. What do you suspect and do first?",
    options: [
      { optionKey: "A", text: "Offer warm water and let them lie flat to nap" },
      { optionKey: "B", text: "Suspect a Pulmonary Embolism or cardiac emergency; keep seated calmly, call VACS Emergency / 112 with RN SBAR vitals first" },
      { optionKey: "C", text: "Massage the client's calves vigorously" },
      { optionKey: "D", text: "Wait until evening shift handover to mention it" },
    ],
    correctOptionKey: "B",
    rationale: "Sudden chest pain, tachycardia, hypotension, and diaphoresis in an immobilized client indicate a potential PE or cardiac event requiring emergency escalation.",
    isRedFlagScenario: true,
  },
  {
    id: "Q16",
    category: "ETHICS_DIGNITY",
    questionText:
      "A client with shortness of breath asks you to turn up their home oxygen concentrator flow rate from 2 L/min to 5 L/min. What must you do?",
    options: [
      { optionKey: "A", text: "Turn it up to 5 L/min immediately to be helpful" },
      { optionKey: "B", text: "Do NOT titrate oxygen independently; raise the client upright and call the VACS Supervising RN immediately" },
      { optionKey: "C", text: "Turn off the oxygen machine completely" },
      { optionKey: "D", text: "Ask a family driver to adjust the dial" },
    ],
    correctOptionKey: "B",
    rationale: "Non-medical caregivers must NEVER titrate oxygen flow rates independently; improper oxygen changes can worsen CO2 retention in COPD clients.",
    isRedFlagScenario: true,
  },
  {
    id: "Q17",
    category: "VITALS",
    questionText:
      "Which body temperature reading is a Critical Red Flag requiring immediate RN escalation for possible sepsis or infection?",
    options: [
      { optionKey: "A", text: "36.8 C (98.2 F)" },
      { optionKey: "B", text: "37.1 C (98.8 F)" },
      { optionKey: "C", text: "38.4 C (101.1 F) - above 38.0 C / 100.4 F" },
      { optionKey: "D", text: "37.3 C (99.1 F)" },
    ],
    correctOptionKey: "C",
    rationale: "A temperature >= 38.0 C (100.4 F) or < 35.0 C (95.0 F) is a critical red flag for pyrexia/sepsis or hypothermia.",
    isRedFlagScenario: true,
  },
  {
    id: "Q18",
    category: "ESCALATION",
    questionText:
      "An 82-year-old female client who is usually calm suddenly becomes confused, restless, and passes scant dark amber urine. What does this pattern most commonly signal in older adults?",
    options: [
      { optionKey: "A", text: "Normal harmless mood change of aging" },
      { optionKey: "B", text: "Possible dehydration and Urinary Tract Infection (UTI) requiring fluid tracking, vitals, and RN review" },
      { optionKey: "C", text: "Need to restrict all drinking water" },
      { optionKey: "D", text: "Time to give unprescribed antibiotics from home storage" },
    ],
    correctOptionKey: "B",
    rationale: "In geriatric clients, sudden confusion plus dark concentrated urine often points to dehydration or UTI. Track mL output, log vitals, and alert the RN.",
    isRedFlagScenario: true,
  },
  {
    id: "Q19",
    category: "ESCALATION",
    questionText:
      "To prevent orthostatic hypotension when helping an older client out of bed in the morning, what should you do?",
    options: [
      { optionKey: "A", text: "Pull them straight up to standing in one fast motion" },
      { optionKey: "B", text: "Help them sit on the edge of the bed ('dangle' feet) for about 2 minutes while staying beside them before standing" },
      { optionKey: "C", text: "Leave them standing alone while you fetch slippers" },
      { optionKey: "D", text: "Skip mobility altogether without telling the RN" },
    ],
    correctOptionKey: "B",
    rationale: "Dangling at the bed edge for 2 minutes under supervision allows blood pressure to stabilize safely before standing.",
    isRedFlagScenario: false,
  },
  {
    id: "Q20",
    category: "ETHICS_DIGNITY",
    questionText:
      "During the Universal VACS Ending Steps Protocol, which combination of final bedside checks prevents falls and ensures safety?",
    options: [
      { optionKey: "A", text: "Leave bed raised high and put phone across the room" },
      { optionKey: "B", text: "Smooth linens, place call device within reach, lower bed to lowest position, perform hand hygiene, and log in VACS Care Log" },
      { optionKey: "C", text: "Leave privacy curtains drawn tight and skip handwashing" },
      { optionKey: "D", text: "Ask the client to write their own care log" },
    ],
    correctOptionKey: "B",
    rationale: "Call device reach, lowest bed height, comfortable alignment, closing hand hygiene, and digital documentation are mandatory VACS closing steps.",
    isRedFlagScenario: false,
  },
  {
    id: "Q21",
    category: "VITALS",
    questionText:
      "A client's Blood Pressure reads 86/54 mmHg with dizziness. Which positioning action is strictly PROHIBITED without direct RN instruction?",
    options: [
      { optionKey: "A", text: "Keeping the client calm and lying flat or supported while calling the RN" },
      { optionKey: "B", text: "Independently placing the client in head-down Trendelenburg position" },
      { optionKey: "C", text: "Checking heart rate and reporting 86/54 mmHg to Nurse Eunice" },
      { optionKey: "D", text: "Staying beside the client so they do not fall" },
    ],
    correctOptionKey: "B",
    rationale: "Caregivers must NEVER place a hypotensive client in Trendelenburg independently; it can worsen breathing or head pressure.",
    isRedFlagScenario: true,
  },
  {
    id: "Q22",
    category: "ESCALATION",
    questionText:
      "When calling Nurse Eunice (VACS Supervising RN) using SBAR for an emergency, what must you state in your very first sentence?",
    options: [
      { optionKey: "A", text: "A summary of what housekeeping chores you finished today" },
      { optionKey: "B", text: "The client's name and the most critical abnormal vital sign or physical red flag immediately" },
      { optionKey: "C", text: "Your upcoming weekend shift schedule" },
      { optionKey: "D", text: "A guess about what medical diagnosis you think the client has" },
    ],
    correctOptionKey: "B",
    rationale: "SBAR leads with Situation: client identity and the most critical abnormal vital sign so the RN immediately grasps urgency.",
    isRedFlagScenario: true,
  },
  {
    id: "Q23",
    category: "VITALS",
    questionText:
      "Before taking a client's resting Blood Pressure with a calibrated cuff, how should their arm and posture be arranged?",
    options: [
      { optionKey: "A", text: "Standing up immediately after walking with the arm dangling down" },
      { optionKey: "B", text: "Seated quietly for 5 minutes with feet flat and the cuffed arm supported at heart level" },
      { optionKey: "C", text: "Cuff placed loosely over a thick sweater" },
      { optionKey: "D", text: "Legs tightly crossed at the knees" },
    ],
    correctOptionKey: "B",
    rationale: "Proper cuff size, bare arm supported at heart level, flat feet, and 5 minutes of rest ensure accurate BP numbers.",
    isRedFlagScenario: false,
  },
  {
    id: "Q24",
    category: "INFECTION_CONTROL",
    questionText:
      "While giving a partial bed bath, you inspect the client's lower back (sacrum) and heels. Why is this step mandatory?",
    options: [
      { optionKey: "A", text: "To check for early Stage-1 redness or skin breakdown over bony pressure points" },
      { optionKey: "B", text: "To apply prescription wound stitches yourself" },
      { optionKey: "C", text: "Only required once every 3 months" },
      { optionKey: "D", text: "To count how many bedsheets are in the room" },
    ],
    correctOptionKey: "A",
    rationale: "Early Stage-1 redness over sacrum, heels, elbows, and trochanters signals pressure injury risk that must be reported to the RN.",
    isRedFlagScenario: false,
  },
  {
    id: "Q25",
    category: "ETHICS_DIGNITY",
    questionText:
      "Which statement best describes a VACS caregiver's non-medical medication role?",
    options: [
      { optionKey: "A", text: "Give verbal reminders for pre-packaged medications, observe adherence/side effects, and log without administering prescriptions or injections" },
      { optionKey: "B", text: "Inject insulin and insert IV antibiotics when the family is busy" },
      { optionKey: "C", text: "Crush and push pills down a feeding tube independently" },
      { optionKey: "D", text: "Reduce blood pressure doses when readings look normal" },
    ],
    correctOptionKey: "A",
    rationale: "VACS aides deliver non-medical reminders and observe side effects; administering prescriptions via veins or feeding tubes is strictly outside scope.",
    isRedFlagScenario: false,
  },
  {
    id: "Q26",
    category: "ESCALATION",
    questionText:
      "Using the FAST check for suspected stroke, what does 'FAST' stand for?",
    options: [
      { optionKey: "A", text: "Food, Appetite, Sleep, Temperature" },
      { optionKey: "B", text: "Face drooping, Arm weakness, Speech difficulty, Time to call emergency / RN immediately" },
      { optionKey: "C", text: "Fluid, Airway, Stockings, Transfers" },
      { optionKey: "D", text: "Fever, Allergy, Sitting, Telemetry" },
    ],
    correctOptionKey: "B",
    rationale: "Sudden facial droop, one-sided arm weakness, or slurred speech requires immediate emergency escalation.",
    isRedFlagScenario: true,
  },
  {
    id: "Q27",
    category: "VITALS",
    questionText:
      "Which Respiratory Rate falls within the normal resting adult baseline?",
    options: [
      { optionKey: "A", text: "8 breaths/min" },
      { optionKey: "B", text: "12 to 20 breaths/min" },
      { optionKey: "C", text: "28 breaths/min" },
      { optionKey: "D", text: "34 breaths/min" },
    ],
    correctOptionKey: "B",
    rationale: "Normal adult respirations are 12-20 breaths/min. Below 12 or above 24 requires immediate RN escalation.",
    isRedFlagScenario: false,
  },
  {
    id: "Q28",
    category: "ETHICS_DIGNITY",
    questionText:
      "Which digital shift log entry meets VACS objective documentation standards?",
    options: [
      { optionKey: "A", text: "'Client ate well today and seemed okay.'" },
      { optionKey: "B", text: "'Client ate 75% of soft vegetable lunch upright at 90 degrees and drank 300 mL water. BP 122/76 mmHg, HR 74 bpm.'" },
      { optionKey: "C", text: "'Client has malaria and needs prescription antibiotics.'" },
      { optionKey: "D", text: "'Skipped vitals because machine looked dusty.'" },
    ],
    correctOptionKey: "B",
    rationale: "Shift logs must use objective numbers (%, mL, exact vitals) and avoid vague summaries or medical diagnoses.",
    isRedFlagScenario: false,
  },
  {
    id: "Q29",
    category: "INFECTION_CONTROL",
    questionText:
      "During a home care visit in Owerri Municipal, how should you manage work surfaces when changing soiled linens or briefs?",
    options: [
      { optionKey: "A", text: "Place soiled briefs directly on the clean dining table" },
      { optionKey: "B", text: "Maintain a barrier between clean supplies and contaminated items, roll soiled linens inward away from scrubs, and sanitize surfaces" },
      { optionKey: "C", text: "Shake soiled bedsheets in the air to dust them off" },
      { optionKey: "D", text: "Reuse the same gloves to prepare lunch afterward" },
    ],
    correctOptionKey: "B",
    rationale: "Separating clean vs. contaminated areas and rolling linens inward prevents cross-contamination.",
    isRedFlagScenario: false,
  },
  {
    id: "Q30",
    category: "INFECTION_CONTROL",
    questionText:
      "Which transfer body-mechanics rule protects a caregiver from lower back strain?",
    options: [
      { optionKey: "A", text: "Keep feet together and twist your spine while lifting" },
      { optionKey: "B", text: "Use a wide base of support, bend at the knees, keep lumbar spine neutral, and pivot with your feet" },
      { optionKey: "C", text: "Hold the client as far away from your body as possible" },
      { optionKey: "D", text: "Pull rapidly on the client's shoulder joint" },
    ],
    correctOptionKey: "B",
    rationale: "Wide stance, leg power, neutral spine, and pivoting with the feet protect both client and caregiver.",
    isRedFlagScenario: false,
  },
  {
    id: "Q31",
    category: "VITALS",
    questionText:
      "A client's radial pulse measures 44 bpm and feels irregular. What should you do?",
    options: [
      { optionKey: "A", text: "Ignore it if the client is watching television" },
      { optionKey: "B", text: "Check if the client feels dizzy or weak, ensure they are resting safely, and escalate HR 44 bpm (bradycardia) to the Supervising RN immediately" },
      { optionKey: "C", text: "Have the client run in place to speed up the heart" },
      { optionKey: "D", text: "Log 65 bpm so the family does not worry" },
    ],
    correctOptionKey: "B",
    rationale: "Never falsify vitals. HR < 50 bpm with irregularity is a critical red flag requiring immediate RN notification.",
    isRedFlagScenario: true,
  },
  {
    id: "Q32",
    category: "ETHICS_DIGNITY",
    questionText:
      "What is the first step in the Universal VACS Beginning Steps Protocol before entering a client's bedroom?",
    options: [
      { optionKey: "A", text: "Walk straight in quickly to check vitals" },
      { optionKey: "B", text: "Knock on the door, pause, and enter only after acknowledgment" },
      { optionKey: "C", text: "Turn on bright overhead lights without knocking" },
      { optionKey: "D", text: "Open all drawers looking for towels first" },
    ],
    correctOptionKey: "B",
    rationale: "Knocking and waiting for acknowledgment respects client privacy and household dignity.",
    isRedFlagScenario: false,
  },
  {
    id: "Q33",
    category: "ESCALATION",
    questionText:
      "During mealtime in a home with an older client who has swallowing difficulty, which precaution reduces choking and aspiration?",
    options: [
      { optionKey: "A", text: "Position client upright at 90 degrees during meals and for at least 30 minutes afterward" },
      { optionKey: "B", text: "Feed while the client is lying flat at 15 degrees" },
      { optionKey: "C", text: "Put large spoonfuls in quickly before the previous bite is swallowed" },
      { optionKey: "D", text: "Offer thin liquids through a straw if coughing starts" },
    ],
    correctOptionKey: "A",
    rationale: "90-degree upright alignment during and 30 minutes after intake protects the airway from aspiration.",
    isRedFlagScenario: false,
  },
  {
    id: "Q34",
    category: "INFECTION_CONTROL",
    questionText:
      "What environmental hazard check is part of Light Housekeeping & Safe Home Environment duties?",
    options: [
      { optionKey: "A", text: "Leaving loose throw rugs and electrical cords across bedroom walkways" },
      { optionKey: "B", text: "Securing loose mats, clearing clutter/cords, checking pathway lighting, and sanitizing high-touch surfaces" },
      { optionKey: "C", text: "Waxing bathroom tiles until slippery" },
      { optionKey: "D", text: "Turning off nightlights near the toilet" },
    ],
    correctOptionKey: "B",
    rationale: "Clearing fall hazards and maintaining lit walkways directly prevents severe domestic falls.",
    isRedFlagScenario: false,
  },
  {
    id: "Q35",
    category: "VITALS",
    questionText:
      "If a client's axillary temperature is 34.7 C (94.5 F) and their skin feels cold and clammy, how should this be classified?",
    options: [
      { optionKey: "A", text: "Normal healthy baseline" },
      { optionKey: "B", text: "Critical Red Flag (< 35.0 C / Hypothermia) requiring warming blankets and immediate RN escalation" },
      { optionKey: "C", text: "Warning only; give iced water" },
      { optionKey: "D", text: "Do not document readings below 36 C" },
    ],
    correctOptionKey: "B",
    rationale: "Temperature below 35.0 C (95.0 F) indicates hypothermia, a critical red flag requiring immediate RN contact.",
    isRedFlagScenario: true,
  },
  {
    id: "Q36",
    category: "ESCALATION",
    questionText:
      "What is the official VACS Nurse Supervisory Dispatch phone number for Owerri caregivers needing urgent RN guidance?",
    options: [
      { optionKey: "A", text: "0806 214 6613" },
      { optionKey: "B", text: "Wait until Monday morning email only" },
      { optionKey: "C", text: "Ask a neighbor for a phone number" },
      { optionKey: "D", text: "Only message on social media" },
    ],
    correctOptionKey: "A",
    rationale: "VACS Supervisory & Dispatch line is 0806 214 6613 (alongside 112 for life-threatening emergencies).",
    isRedFlagScenario: false,
  },
  {
    id: "Q37",
    category: "ETHICS_DIGNITY",
    questionText:
      "A family member offers you extra cash privately to perform an unapproved medical injection without telling VACS Dispatch. How must you respond?",
    options: [
      { optionKey: "A", text: "Accept the cash quietly since the family requested it" },
      { optionKey: "B", text: "Politely decline; explain VACS strictly provides RN-overseen non-medical care and notify your RN Supervisor / Dispatch" },
      { optionKey: "C", text: "Agree to perform the injection after clocking out" },
      { optionKey: "D", text: "Leave the client unattended without notice" },
    ],
    correctOptionKey: "B",
    rationale: "Non-medical scope rules and VACS integrity strictly prohibit private side arrangements or medical injections.",
    isRedFlagScenario: false,
  },
  {
    id: "Q38",
    category: "VITALS",
    questionText:
      "Which Blood Pressure reading falls into the Warning Parameter range requiring closer monitoring and documentation?",
    options: [
      { optionKey: "A", text: "112 / 72 mmHg" },
      { optionKey: "B", text: "136 / 86 mmHg" },
      { optionKey: "C", text: "190 / 118 mmHg" },
      { optionKey: "D", text: "82 / 50 mmHg" },
    ],
    correctOptionKey: "B",
    rationale: "130-139 / 81-89 mmHg sits in the Warning range (monitor closely), whereas < 90/60 or >= 180/110 is a Critical Red Flag.",
    isRedFlagScenario: false,
  },
  {
    id: "Q39",
    category: "INFECTION_CONTROL",
    questionText:
      "When placing a TED compression stocking over a client's foot, what final check confirms safe circulation?",
    options: [
      { optionKey: "A", text: "Roll the top band down below the ankle tightly" },
      { optionKey: "B", text: "Confirm there are zero wrinkles along the leg and toes remain warm and uncompressed" },
      { optionKey: "C", text: "Twist the heel pocket sideways" },
      { optionKey: "D", text: "Leave wrinkles under the calf" },
    ],
    correctOptionKey: "B",
    rationale: "Wrinkle-free alignment and uncompressed warm toes prevent pressure necrosis and impaired circulation.",
    isRedFlagScenario: false,
  },
  {
    id: "Q40",
    category: "ESCALATION",
    questionText:
      "You finish assisting a client in Irete with hygiene and notice their SpO2 dropped from 97% to 84% with flaring nostrils. After raising the head of bed to 90 degrees, what is your next action?",
    options: [
      { optionKey: "A", text: "Leave the room to wash laundry and check back in 45 minutes" },
      { optionKey: "B", text: "Stay with the client and call Nurse Eunice / VACS Supervisory Dispatch immediately leading with SpO2 84% and respiratory distress" },
      { optionKey: "C", text: "Lay the client flat on their stomach" },
      { optionKey: "D", text: "Give a glass of cold juice" },
    ],
    correctOptionKey: "B",
    rationale: "SpO2 84% with flaring nostrils is critical hypoxia. Maintain upright positioning, stay with the client, and escalate immediately with the SpO2 number first.",
    isRedFlagScenario: true,
  },
];
