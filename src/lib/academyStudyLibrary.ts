import { ACADEMY_TIERS, TIERED_ACADEMY_QUESTIONS } from "./academyTieredCurriculum";
import type { AcademyTierId } from "./academyTieredCurriculum";

export interface StudyLibraryChapter {
  chapterId: string;
  chapterNumber: 1 | 2 | 3;
  title: string;
  readTimeMins: number;
  lessonBody: string;
  fieldExample: string;
  keyTakeaways: string[];
}

export interface StudyLibraryPracticeQuestion {
  id: string;
  topicLabel: string;
  questionText: string;
  options: {
    optionKey: "A" | "B" | "C" | "D";
    text: string;
  }[];
  correctOptionKey: "A" | "B" | "C" | "D";
  rationale: string;
}

export interface StudyLibrarySubjectUnit {
  courseId: string;
  tierId: AcademyTierId;
  weekLabel: string;
  weekNumber: number;
  recommendedDays: number;
  estimatedHours: number;
  subjectSummary: string;
  examTopicsCovered: string[];
  chapters: StudyLibraryChapter[];
  practiceChecks: StudyLibraryPracticeQuestion[];
}

export type SanitizedStudyLibraryUnit = Omit<StudyLibrarySubjectUnit, "practiceChecks"> & {
  practiceChecks: Omit<StudyLibraryPracticeQuestion, "correctOptionKey" | "rationale">[];
};

const RAW_STUDY_LIBRARY_UNITS: Record<string, Omit<StudyLibrarySubjectUnit, "examTopicsCovered">> = {
  // =========================================================================
  // LEVEL 1: PCA (Weeks 1 - 4)
  // =========================================================================
  "t1-ethics-boundaries": {
    courseId: "t1-ethics-boundaries",
    tierId: "TIER_1",
    weekLabel: "Week 1 of 16",
    weekNumber: 1,
    recommendedDays: 7,
    estimatedHours: 6,
    subjectSummary:
      "Learn exact non-medical boundaries, medication reminder limits, 12-hour WAT shift locks, side-payment rules, and when to call VACS Dispatch.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Your Non-Medical Role: Observe, Help & Report",
        readTimeMins: 25,
        lessonBody:
          "VACS caregivers give warm daily living support, never medical treatment. You help clients bathe, eat safely, move around the house, keep rooms tidy, and stay company. You never diagnose sickness, give injections, insert drips, start feeding-tube boluses, or change tablet schedules. If a client refuses a medication reminder, stay calm—never force, hide, or argue. Record the refusal truthfully and notify the family and Supervising RN. Report any sign of neglect or abuse—unexplained bruises, missed meals, harsh shouting, locked rooms, or sudden fear—privately to the Supervising RN right away. Even when a family asks nicely or offers extra cash, medical tasks belong only to licensed nurses and doctors.",
        fieldExample:
          "In New Owerri, a client complains of a sudden headache and asks for an extra blood pressure tablet, then refuses her evening reminder later. You give NO extra pill, never force the evening dose, log exact times factually, and call VACS Dispatch (0806 214 6613).",
        keyTakeaways: [
          "Never give pills independently, inject insulin, or crush pills into feeding tubes.",
          "Give only calm verbal reminders; if refused, never force or hide pills—report to RN and family.",
          "Report suspected neglect, abuse, or unexplained injuries privately to the Supervising RN immediately.",
          "Decline private cash offers outside VACS and report them to Dispatch.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "12-Hour WAT Shift Locks & Live Camera Rules",
        readTimeMins: 25,
        lessonBody:
          "VACS runs on 12-hour Nigeria time (WAT) shift windows protected by a single-staff shift lock. Only one caregiver can be clocked in for a client at a time so care stays accountable. Always use live camera capture inside the app during clock-in and task checks. Never upload old saved photos from your phone gallery, and never ask a driver or friend to sign in for you.",
        fieldExample:
          "You arrive at 8:00 AM WAT and see the outgoing caregiver forgot to close Shift Handover. Wait safely, contact the outgoing caregiver or Dispatch to release the shift lock properly, and never work unlogged.",
        keyTakeaways: [
          "Clock in and out in 12h AM/PM WAT time using live camera checks only.",
          "Respect single-staff client locks; complete handover before releasing shifts.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "When to Stop Work & Call 0806 214 6613",
        readTimeMins: 25,
        lessonBody:
          "Knowing when to stop routine cleaning and ask for help is what separates a trained caregiver from a domestic helper. Whenever a client shows sudden pain, severe dizziness, coughing during meals, fever, or odd readings, pause sweeping or laundry immediately, keep the client safe and supported, and call VACS Supervisory Dispatch on 0806 214 6613 (plus 112 in immediate emergencies).",
        fieldExample:
          "Instead of waiting until your 4:00 PM shift ends to mention a high fever, you call 0806 214 6613 at once with the exact thermometer number.",
        keyTakeaways: [
          "Official VACS Supervisory Dispatch line: 0806 214 6613.",
          "Safety alerts always come before household chores. Never wait until shift end.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T1-1A",
        topicLabel: "Non-Medical Scope",
        questionText:
          "A client's relative offers you ₦5,000 privately to give a quick Vitamin B injection at home without logging it. What must you do?",
        options: [
          { optionKey: "A", text: "Give the injection carefully after clocking out." },
          { optionKey: "B", text: "Politely refuse both the injection and private payment, keep care non-medical, and report the request to VACS Dispatch." },
          { optionKey: "C", text: "Take the money and ask the neighbor to watch." },
          { optionKey: "D", text: "Replace the injection with leftover antibiotics." },
        ],
        correctOptionKey: "B",
        rationale:
          "Non-medical boundaries forbid all injections and private side payments outside VACS.",
      },
      {
        id: "PC-T1-1B",
        topicLabel: "Shift Lock Rules",
        questionText:
          "At shift start, the app warns that the morning caregiver has not released the single-staff lock yet. What is right?",
        options: [
          { optionKey: "A", text: "Have the security guard sign you in using a gallery screenshot." },
          { optionKey: "B", text: "Wait for handover release or call Dispatch on 0806 214 6613 so the lock transfers cleanly." },
          { optionKey: "C", text: "Uninstall the app and keep hours on paper." },
          { optionKey: "D", text: "Work silently all week without clocking in." },
        ],
        correctOptionKey: "B",
        rationale:
          "Single-staff shift locks and live camera checks protect shift records and client safety.",
      },
      {
        id: "PC-T1-1C",
        topicLabel: "Medication Refusal",
        questionText:
          "A client refuses your calm evening reminder to take their prescribed blood pressure tablet. What is the right action?",
        options: [
          { optionKey: "A", text: "Hide the crushed tablet inside warm custard without saying anything." },
          { optionKey: "B", text: "Respect the refusal calmly with zero force, write the exact time truthfully, and notify the family and Supervising RN." },
          { optionKey: "C", text: "Force the tablet into their mouth so they stay healthy." },
          { optionKey: "D", text: "Record 'taken' so the family does not worry." },
        ],
        correctOptionKey: "B",
        rationale:
          "Never force, hide, or administer medicines. Log refusals objectively and notify the RN and family.",
      },
    ],
  },

  "t1-hygiene-sanitation": {
    courseId: "t1-hygiene-sanitation",
    tierId: "TIER_1",
    weekLabel: "Week 2 of 16",
    weekNumber: 2,
    recommendedDays: 7,
    estimatedHours: 6,
    subjectSummary:
      "Master the 20-second handwashing steps, clean-paper faucet barriers, laundry handling, and separating kitchen surfaces from soiled care areas.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "The 20-Second Handwashing Standard",
        readTimeMins: 25,
        lessonBody:
          "Clean hands protect fragile older adults more than any other habit. Wash with liquid soap and clean running water for at least 20 full seconds before and after client contact, even if you plan to wear gloves. Scrub every part: palms, backs of hands, spaces between fingers, thumbs, wrists, and under fingernails (cuticles).",
        fieldExample:
          "Before entering Madam Grace's bedroom and right after emptying her commode, you spend 20 full seconds lathering every hand surface, never a quick 5-second splash.",
        keyTakeaways: [
          "Scrub 6 hand zones for 20 seconds minimum.",
          "Rinse with fingers pointing downward so dirty water runs off fingertips, not up arms.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Tap Barriers & Clean vs. Soiled Separation",
        readTimeMins: 25,
        lessonBody:
          "Manual bathroom taps carry germs from unwashed hands. Never shut a twist faucet directly with freshly washed bare palms. Dry hands from fingertips to wrists first, then grip the handle with a clean dry disposable paper towel (or use your elbow). When changing damp sheets or briefs, roll soiled linen inward away from your navy VACS scrubs and never place soiled items near food tables.",
        fieldExample:
          "In a shared Nigerian family home, kitchen dish towels stay strictly in the kitchen drawer while bathroom and bedside cloths stay labeled and stored separately.",
        keyTakeaways: [
          "Shut manual taps with a clean dry paper towel or elbow.",
          "Roll soiled linens inward away from scrubs; never shake sheets in the air.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Safe Spills, Household Sanitizing & Home Fire Response",
        readTimeMins: 24,
        lessonBody:
          "Keep bedrails, dining trays, toilet handles, and door knobs wiped clean with mild household disinfectant. Never reuse hygiene gloves to handle lunch plates. Wipe up water, oil, or soup spills IMMEDIATELY—never leave a wet floor while finishing another chore or hide it under a rug. For home fire safety: raise the alarm right away, help the client leave calmly if the exit path is safe, call 112 and VACS Dispatch (0806 214 6613), and NEVER re-enter a burning or smoke-filled house. Leave sterile hospital wound dressings to visiting nurses.",
        fieldExample:
          "When soup splashes on hallway tiles, you warn the family, block the spot safely, and dry it completely before carrying on. If smoke erupts from a cooker, you evacuate the client safely first, dial 112, and stay outside.",
        keyTakeaways: [
          "Never cook or serve meals in gloves worn for toileting or laundry.",
          "Clean and dry floor spills immediately to prevent sudden home falls.",
          "Home fire steps: raise alarm, evacuate client if safe, call 112, and never re-enter.",
          "Sanitize high-touch surfaces (door knobs, bedrails, bathroom taps) daily.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T1-2A",
        topicLabel: "Hand Hygiene",
        questionText:
          "You finished drying your freshly washed hands in a home bathroom with a twist-handle tap. How do you turn the water off cleanly?",
        options: [
          { optionKey: "A", text: "Grip the metal tap directly with your wet palm." },
          { optionKey: "B", text: "Use a clean dry paper towel barrier (or elbow) between your clean hand and the tap." },
          { optionKey: "C", text: "Wipe it with your VACS uniform sleeve." },
          { optionKey: "D", text: "Leave the tap running all afternoon." },
        ],
        correctOptionKey: "B",
        rationale:
          "A clean dry paper towel barrier prevents dirty tap handles from re-contaminating washed hands.",
      },
      {
        id: "PC-T1-2B",
        topicLabel: "Clean vs Soiled Separation",
        questionText:
          "When pulling off damp soiled bedsheets in a client's bedroom, what keeps germs off your clothes and room dust clean?",
        options: [
          { optionKey: "A", text: "Shake the bedsheets hard in the air first." },
          { optionKey: "B", text: "Fold and roll soiled edges inward away from your uniform directly into the laundry bag." },
          { optionKey: "C", text: "Rest them on the clean dining chairs." },
          { optionKey: "D", text: "Reuse your toileting gloves to plate lunch." },
        ],
        correctOptionKey: "B",
        rationale:
          "Rolling soiled linen inward without shaking stops dust and germs from spreading onto uniforms or room surfaces.",
      },
    ],
  },

  "t1-dignity-privacy": {
    courseId: "t1-dignity-privacy",
    tierId: "TIER_1",
    weekLabel: "Week 3 of 16",
    weekNumber: 3,
    recommendedDays: 7,
    estimatedHours: 6,
    subjectSummary:
      "Practice knock-and-wait entry, warm Nigerian elder respect, privacy draping, confidential logs, and mandatory bedside closing checks.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Universal Beginning Steps & Respectful Greeting",
        readTimeMins: 20,
        lessonBody:
          "Respect starts at the bedroom door. Always knock softly, wait for an answer, and enter calmly. Never burst into an older adult's room unannounced. Greet them warmly using their preferred Nigerian name or title (such as Chief, Papa, Mama, or Sir/Ma), introduce yourself as a VACS caregiver, and clearly explain what you want to help with before touching them or their things.",
        fieldExample:
          "You knock, hear Papa Bernard say 'Come in,' greet him respectfully, explain it is time for his warm towel wash, and close the bedroom curtain before uncovering an arm.",
        keyTakeaways: [
          "Knock, pause, greet by preferred title, and ask permission before every task.",
          "Close bedroom doors and draw curtains before personal care starts.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "NDPA Privacy, Confidentiality & Safeguarding Duty",
        readTimeMins: 28,
        lessonBody:
          "Families invite VACS into private homes based on complete trust and NDPA privacy protection. Keep every detail—medicines, mobility limits, family talks, or photos—strictly private inside VACS Care Logs. Never discuss a client's health with neighbors, drivers, or on WhatsApp. Safeguarding dignity also means watching for signs of neglect or abuse: unexplained bruises, unpaid-for hunger, withheld water, harsh shouting, locked doors, or sudden fear around a visitor. Report factual observations privately to the Supervising RN right away—never confront angrily or post online.",
        fieldExample:
          "A friendly neighbor asks why Mama uses a walker—you politely keep it private. If you instead spot fresh unexplained arm bruises and fear around a visitor, you keep Mama calm, document facts objectively, and report privately to the Supervising RN immediately.",
        keyTakeaways: [
          "Never gossip with neighbors, show Care Logs to visitors, or post on WhatsApp.",
          "Protect client records strictly under NDPA privacy standards.",
          "Report suspected neglect, mistreatment, or unexplained bruises privately to the Supervising RN at once.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Universal Ending Steps Before Leaving Bedside",
        readTimeMins: 25,
        lessonBody:
          "Never walk away from a bedside without completing closing safety checks: straighten wrinkled bedsheets so skin stays comfortable, place the client's phone or call bell directly within arm's reach, lower an adjustable bed to its lowest safe height, open or close curtains as the client prefers, wash hands, and log objective notes right away.",
        fieldExample:
          "Before stepping into the kitchen, you double-check that Mama's phone is on her bedside stool within easy reach and the bed height is all the way down.",
        keyTakeaways: [
          "Smooth linens, lower the bed, and place the call bell or phone within reach.",
          "Complete closing hand hygiene and write factual care notes.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T1-3A",
        topicLabel: "Confidentiality",
        questionText:
          "A compound neighbor greets you outside and asks what tablet caused the older client's dizziness yesterday. Best reply?",
        options: [
          { optionKey: "A", text: "Name the tablet quickly so they can help pray." },
          { optionKey: "B", text: "Politely explain that all client and household details stay strictly confidential inside VACS records." },
          { optionKey: "C", text: "Let the neighbor read yesterday's Care Log on your phone." },
          { optionKey: "D", text: "Post a general warning on WhatsApp without naming the estate." },
        ],
        correctOptionKey: "B",
        rationale:
          "Protecting household confidentiality is a core ethical duty for every VACS caregiver.",
      },
      {
        id: "PC-T1-3B",
        topicLabel: "Closing Bedside Checks",
        questionText:
          "Before leaving a client resting in bed to tidy the kitchen, which bedside checks protect safety?",
        options: [
          { optionKey: "A", text: "Leave the bed raised high so you don't bend down later." },
          { optionKey: "B", text: "Smooth wrinkles out of linens, place phone/call bell within easy reach, lower bed all the way, and wash hands." },
          { optionKey: "C", text: "Put the phone across the room to prevent calls." },
          { optionKey: "D", text: "Ask the client to write their own evening Care Log." },
        ],
        correctOptionKey: "B",
        rationale:
          "Lowest bed height, call device within reach, smooth sheets, and hand hygiene prevent falls and discomfort.",
      },
    ],
  },

  "t1-nutrition-hydration": {
    courseId: "t1-nutrition-hydration",
    tierId: "TIER_1",
    weekLabel: "Week 4 of 16",
    weekNumber: 4,
    recommendedDays: 7,
    estimatedHours: 6,
    subjectSummary:
      "Serve approved meals upright at 90 degrees, spot choking/aspiration warning sounds immediately, and write exact meal %, water mL, and daily care notes.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "90-Degree Upright Posture & Body-Position Words",
        readTimeMins: 28,
        lessonBody:
          "Serve only foods approved in the client's care plan (soft swallows, low-salt soups, chopped meals). Always sit the client upright at a full 90 degrees while eating or drinking AND for at least 30 minutes afterward. Learn the four bed-position words families and nurses use: Semi-Fowler (head raised about 30° for comfort and easier breathing), supine (lying flat on the back), prone (lying flat on the stomach), and side-lying (resting on one side with pillow support). Never offer food or drink while lying flat (supine) or prone.",
        fieldExample:
          "Before serving warm oats in the morning, you help Papa sit fully upright at 90 degrees supported by firm pillows, let him rest upright for 30 minutes afterward, then lower gently to Semi-Fowler (30°) if the RN plan asks for comfort rest.",
        keyTakeaways: [
          "Always position upright at 90 degrees during meals AND 30 minutes after.",
          "Position terms: Semi-Fowler (30°), supine (flat back), prone (stomach), side-lying.",
          "Serve unhurried small bites; never feed a client lying flat.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Spotting Choking & Wet-Voice Red Flags",
        readTimeMins: 25,
        lessonBody:
          "When thin drinks or soup slip toward the windpipe, clients often cough repeatedly right after sipping or develop a wet, gurgly voice. Never offer extra water to 'wash it down' and never lay the client flat! Stop ALL food and water immediately, keep them upright at 90 degrees, gently encourage small coughs if awake, and call the VACS Supervising RN right away.",
        fieldExample:
          "During lunch in Umuguma, a client coughs twice after sipping water and sounds gurgly. You put the cup down at once, keep him upright at 90 degrees, and alert Nurse Eunice immediately.",
        keyTakeaways: [
          "Coughing on drinks or a wet voice = stop all food and liquids immediately.",
          "Never push more water to clear coughing; keep 90 degrees upright and call RN.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Objective Logging: Percentages, Milliliters & Numbers",
        readTimeMins: 20,
        lessonBody:
          "Vague words like 'ate well' or 'drank okay' hide dehydration before a family notices. VACS Care Logs must record exact measurable amounts: percentage of meal eaten (e.g., 75%), exact water or tea consumed in milliliters (e.g., 300 mL), and actual measured thermometer or cuff numbers. Never include medical guesses like 'client has malaria.'",
        fieldExample:
          "Good VACS log: 'Client sat upright at 90 degrees, ate 75% of soft vegetable lunch, and drank 300 mL clean water. Urine pale yellow.'",
        keyTakeaways: [
          "Write exact %, mL, and measured numbers rather than 'ate fine' or 'looks sick'.",
          "Never write medical diagnoses in family or shift logs.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T1-4A",
        topicLabel: "Meal & Choking Safety",
        questionText:
          "Mid-sip during lunch, an older client coughs repeatedly and their voice turns wet and gurgly. What do you do first?",
        options: [
          { optionKey: "A", text: "Pour a full glass of cold water to wash down the throat." },
          { optionKey: "B", text: "Stop all food and liquids right away, keep sitting upright at 90 degrees, and notify the Supervising RN immediately." },
          { optionKey: "C", text: "Recline the chair flat so they can nap." },
          { optionKey: "D", text: "Finish serving pudding slowly and note it at 5:00 PM." },
        ],
        correctOptionKey: "B",
        rationale:
          "Wet gurgly voice and coughing during intake signal airway risk. Stop food and drinks immediately and keep upright at 90 degrees.",
      },
      {
        id: "PC-T1-4B",
        topicLabel: "Objective Logging",
        questionText:
          "Which log note gives the family and Supervising RN clear, objective non-medical facts?",
        options: [
          { optionKey: "A", text: "'Client drank okay and needs typhoid antibiotics tomorrow.'" },
          { optionKey: "B", text: "'Client ate 80% of warm breakfast upright at 90 degrees and drank 350 mL water; alert and cheerful.'" },
          { optionKey: "C", text: "'Everything was normal, nothing to write.'" },
          { optionKey: "D", text: "'Skipped meals so she would not cough.'" },
        ],
        correctOptionKey: "B",
        rationale:
          "Objective %, mL, and observed posture facts help the RN spot nutrition or hydration dips early without diagnosing.",
      },
    ],
  },

  "t1-new-topics": {
    courseId: "t1-new-topics",
    tierId: "TIER_1",
    weekLabel: "Week 4 · Video Recap",
    weekNumber: 4,
    recommendedDays: 1,
    estimatedHours: 1,
    subjectSummary:
      "Quick video recap of Level 1 body positions, safeguarding reporting, spill cleanup, and home fire safety.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Body Positions: Semi-Fowler, Supine, Prone & Side-Lying",
        readTimeMins: 5,
        lessonBody:
          "Semi-Fowler means the head of the bed is raised about 30 degrees for comfort and easier breathing or safer resting after meals. Supine means lying flat on the back, prone means lying face down on the stomach, and side-lying means resting on one side with pillow support.",
        fieldExample:
          "When your RN Supervisor writes 'Semi-Fowler 30° after meals', raise the head support comfortably—never lay the client flat right after eating.",
        keyTakeaways: [
          "Semi-Fowler = head raised about 30°.",
          "Supine = flat on back; prone = face down; side-lying = on one side.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Safeguarding: Report Neglect or Abuse Immediately",
        readTimeMins: 5,
        lessonBody:
          "If you ever see signs of neglect or abuse by anyone—unexplained bruises, missed meals, harsh shouting, or fear—report privately to your RN Supervisor and Super Admin immediately. Never ignore it or post private details on WhatsApp.",
        fieldExample:
          "Write down exact facts you saw and call your RN Supervisor privately right away.",
        keyTakeaways: [
          "Report neglect or abuse immediately to RN Supervisor and Super Admin.",
          "Keep details confidential inside VACS—never ignore safeguarding concerns.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Spills & Home Fire Safety",
        readTimeMins: 5,
        lessonBody:
          "For spills: block the wet area right away, clean it, dry it completely, and report any fall risk. For a home fire: raise the alarm, move the client to safety only if the path is safe, call 112, and never re-enter a burning building.",
        fieldExample:
          "When water splashes near the bathroom door, block and dry it immediately before helping the client step through.",
        keyTakeaways: [
          "Spills: block, clean, dry, and report fall risks.",
          "Fire: raise alarm, evacuate if safe, call 112, never re-enter.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T1-5A",
        topicLabel: "Body Positions",
        questionText: "Which position has the head raised about 30 degrees for comfort and safer rest?",
        options: [
          { optionKey: "A", text: "Prone (face down)" },
          { optionKey: "B", text: "Semi-Fowler (30°)" },
          { optionKey: "C", text: "Supine (completely flat)" },
          { optionKey: "D", text: "Head tilted downward" },
        ],
        correctOptionKey: "B",
        rationale: "Semi-Fowler keeps the head elevated about 30 degrees for comfort and breathing ease.",
      },
      {
        id: "PC-T1-5B",
        topicLabel: "Spills & Fire",
        questionText: "If smoke and fire start inside a home, what should you NEVER do?",
        options: [
          { optionKey: "A", text: "Raise the alarm immediately" },
          { optionKey: "B", text: "Help the client out safely if the exit is clear" },
          { optionKey: "C", text: "Call 112" },
          { optionKey: "D", text: "Re-enter the burning building" },
        ],
        correctOptionKey: "D",
        rationale: "Never go back inside a burning or smoke-filled building after evacuating.",
      },
    ],
  },

  // =========================================================================
  // LEVEL 2: HCA (Weeks 5 - 8)
  // =========================================================================
  "t2-mobility-falls": {
    courseId: "t2-mobility-falls",
    tierId: "TIER_2",
    weekLabel: "Week 5 of 16",
    weekNumber: 5,
    recommendedDays: 7,
    estimatedHours: 7,
    subjectSummary:
      "Prevent morning dizziness falls with 2-minute bed-edge sitting, lock wheelchair brakes cleanly, protect your back, and fit TED compression stockings safely.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Preventing Dizziness Drops Before Standing",
        readTimeMins: 25,
        lessonBody:
          "Older adults often suffer sudden drops in blood pressure when pulled straight up from lying flat to standing. Before helping any client stand, clear loose mats and cords from the floor, lock BOTH brakes on any wheelchair or bedside commode, and help them sit on the side of the bed with legs dangling calmly for 2 full minutes while staying right beside them.",
        fieldExample:
          "Each morning at 7:00 AM, you sit Papa calmly on the bed edge for 2 full minutes, ask if the room feels steady or spinning, and only then cue a slow steady stand.",
        keyTakeaways: [
          "Sit upright at bed edge with legs dangling for 2 minutes before standing.",
          "Always lock both wheelchair brakes and clear throw rugs before transfers.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Wide-Stance Mechanics, Gait Belts & Walkers/Canes",
        readTimeMins: 28,
        lessonBody:
          "A caregiver's back is easily hurt by twisting or pulling under an arm. Stand with feet shoulder-width apart (wide base), bend your knees, keep your spine straight, and pivot your feet. For standing or walking support, fasten a gait belt snugly (two-finger fit) around the waist over clothing—never pull on arms or armpits. When assisting with a walker or cane, check rubber tips are intact and dry, place a cane on the client's STRONG side, and walk slightly behind and beside the WEAKER side.",
        fieldExample:
          "Helping Papa walk with a cane after left-leg weakness, you check the rubber tip, place the cane in his strong right hand, fasten the gait belt snugly over his shirt, and walk beside his weaker left side.",
        keyTakeaways: [
          "Wide stance, bent knees, straight back, and foot pivots. Never twist your waist.",
          "Fasten a gait belt snugly (2-finger fit) over clothing; never pull under the arms.",
          "Place a cane on the strong side, check rubber tips, and walk beside the weaker side.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Supine TED Compression Stockings",
        readTimeMins: 25,
        lessonBody:
          "If a recovering client uses compression (TED) stockings, put them on FIRST while the client is lying flat in bed before morning walking, never after legs have swelled from walking. Turn the stocking down to the heel pocket, fit the heel squarely, smooth up the calf with zero wrinkles or rolled tight bands below the knee, and check that toes stay warm and unpinched.",
        fieldExample:
          "At 6:45 AM before rising, you check dry intact skin on both calves, smooth the TED stocking up evenly without wrinkles, and confirm warm pink toe tips.",
        keyTakeaways: [
          "Put TED stockings on while lying flat before getting out of bed.",
          "Check for zero wrinkles, unrolled top bands, and warm uncompressed toes.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T2-1A",
        topicLabel: "Safe Bed Transfers",
        questionText:
          "Why do you sit an older client on the edge of the bed with legs dangling for 2 minutes before helping them stand?",
        options: [
          { optionKey: "A", text: "To let blood pressure adjust smoothly and prevent sudden dizziness or fainting falls." },
          { optionKey: "B", text: "So you can walk out to tidy the kitchen alone." },
          { optionKey: "C", text: "To keep wheelchair brakes unlocked." },
          { optionKey: "D", text: "Because standing quickly is unsafe only at night." },
        ],
        correctOptionKey: "A",
        rationale:
          "2 minutes of supervised bed-edge sitting prevents sudden standing dizziness (orthostatic drops).",
      },
      {
        id: "PC-T2-1B",
        topicLabel: "TED Compression Stockings",
        questionText:
          "When should anti-embolism (TED) stockings be fitted, and what check confirms safe circulation?",
        options: [
          { optionKey: "A", text: "After a 2-hour walk, rolled tightly below the knee." },
          { optionKey: "B", text: "While lying flat before morning rising, smoothed wrinkle-free with warm unpinched toes." },
          { optionKey: "C", text: "Over wet skin straight out of the shower." },
          { optionKey: "D", text: "Twisted around the ankle bone." },
        ],
        correctOptionKey: "B",
        rationale:
          "Supine application before standing with zero fabric wrinkles protects venous circulation and skin.",
      },
    ],
  },

  "t2-personal-care-adls": {
    courseId: "t2-personal-care-adls",
    tierId: "TIER_2",
    weekLabel: "Week 6 of 16",
    weekNumber: 6,
    recommendedDays: 7,
    estimatedHours: 7,
    subjectSummary:
      "Deliver warm draped bed baths, check bathwater safely, remove soiled gloves skin-to-skin, and catch Stage-1 skin redness early.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Draped Partial Bed Baths & Water Warmth Checks",
        readTimeMins: 25,
        lessonBody:
          "Partial bed baths protect warmth and dignity when a client cannot stand in the bathroom. Close doors and curtains, cover the body with a clean bath blanket, and uncover only the single part being washed at that moment. Test water warmth on your sensitive inner forearm instead of elbow guesswork, and ask the client if the water feels comfortable. Wash cleanest parts first and private areas last.",
        fieldExample:
          "Washing Mama's arm first while her chest and legs stay warmly covered keeps her relaxed, dignified, and safe from chills or hot burns.",
        keyTakeaways: [
          "Drape completely and uncover only one quadrant at a time.",
          "Test bathwater on inner forearm AND ask the client's comfort.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Weak-Side Dressing, Home PPE & Catheter Observation",
        readTimeMins: 26,
        lessonBody:
          "For weak-side or post-stroke dressing, always undress the STRONG side first and dress the WEAK side first. Protect the household during home isolation with RN-directed PPE (gloves, mask, and disposable apron), peeling gloves off skin-to-skin into a tied bin inside the room and washing hands 20 seconds before touching kitchen items. If a client returns from hospital with a urinary catheter, your role is OBSERVATION ONLY: keep the drainage bag secured below bladder level and free of kinks, and report low, bloody, or cloudy urine—NEVER insert, remove, disconnect, change, or flush it.",
        fieldExample:
          "Changing Papa's shirt after a right-side stroke, you slip the sleeve off his strong left arm first and dress his weak right arm first. You check his catheter bag stays below waist height with straight tubing, then discard PPE cleanly and wash hands 20 seconds.",
        keyTakeaways: [
          "Dressing rule: undress STRONG side first, dress WEAK side first.",
          "Remove isolation PPE (gloves, mask, apron) into a tied bin before leaving the room; wash hands 20s.",
          "Catheter bags: observe only—keep below bladder, unkinked, secured. Never disconnect or flush.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Spotting Early Stage-1 Pressure Redness",
        readTimeMins: 25,
        lessonBody:
          "During every bath or brief change, check bony areas (heels, lower back, hips, and elbows) for redness or skin darkening that stays red when gently touched. NEVER rub or scrub red pressure spots with spirit or massage oil, and NEVER apply leftover prescription creams. Instead lift weight off the spot with soft pillows and report what you see to the Supervising RN.",
        fieldExample:
          "Noticing a red mark on Papa's right heel during bathing, you place a soft pillow under his lower calf so the heel hangs freely, avoid rubbing it, and alert the RN.",
        keyTakeaways: [
          "Check heels, sacrum, hips, and elbows daily for persistent redness.",
          "Offload pressure gently; never rub red pressure points or apply unapproved creams.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T2-2A",
        topicLabel: "Clean Glove Removal",
        questionText:
          "You pinched off the first soiled glove and balled it inside your gloved hand. What is your next step for the second glove?",
        options: [
          { optionKey: "A", text: "Pinch the dirty outside of the second glove with your bare thumb." },
          { optionKey: "B", text: "Slide clean bare fingers under the inside clean wrist cuff (skin-to-skin) and roll it down inside-out over the first." },
          { optionKey: "C", text: "Keep it on while serving dinner." },
          { optionKey: "D", text: "Put it in your pocket until shift end." },
        ],
        correctOptionKey: "B",
        rationale:
          "Skin-to-skin cuff rolling keeps bare fingers away from soiled surfaces.",
      },
      {
        id: "PC-T2-2B",
        topicLabel: "Early Skin Redness",
        questionText:
          "You spot a red area on a client's heel that does not fade after shifting weight. What is the correct non-medical step?",
        options: [
          { optionKey: "A", text: "Massage the red heel hard with alcohol spirit." },
          { optionKey: "B", text: "Float the heel off the bed with a pillow, do not scrub it, log what you saw, and call the Supervising RN." },
          { optionKey: "C", text: "Apply leftover wound cream found in a cabinet." },
          { optionKey: "D", text: "Wait until skin opens before reporting." },
        ],
        correctOptionKey: "B",
        rationale:
          "Early redness requires immediate weight offloading and RN reporting without rubbing or unprescribed creams.",
      },
    ],
  },

  "t2-wellness-logs": {
    courseId: "t2-wellness-logs",
    tierId: "TIER_2",
    weekLabel: "Week 7 of 16",
    weekNumber: 7,
    recommendedDays: 7,
    estimatedHours: 7,
    subjectSummary:
      "Master proper resting BP setup, 60-second pulse and quiet breath counts, normal baseline ranges, dark-skin oxygen cues, and red-flag reporting.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Accurate Pulse, Breathing & Resting Blood Pressure",
        readTimeMins: 30,
        lessonBody:
          "Accurate numbers take patience. For Blood Pressure: rest the client quietly for 5 minutes with feet flat on the floor (never crossed) and bare cuffed arm supported level with their heart. For wrist pulse: use index and middle fingers ONLY (never your thumb, which has its own pulse) and count a full 60 seconds to catch missed beats. Immediately after, keep fingers lightly on the wrist and discreetly watch chest rises for 60 seconds so the client does not change their breathing.",
        fieldExample:
          "Mrs. Okonkwo just walked from the dining room. Instead of squeezing the cuff right away, you let her chat calmly seated for 5 minutes, uncross her legs, rest her bare arm on a table pillow at heart height, and measure cleanly.",
        keyTakeaways: [
          "5 min quiet rest, flat feet, bare arm at heart level for BP.",
          "Index + middle fingers (never thumb) 60s pulse, then silent 60s breathing count.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Normal Ranges vs. Critical Red-Flag Thresholds",
        readTimeMins: 25,
        lessonBody:
          "Memorize normal adult baselines: Heart Rate 60–100 bpm; Breathing 12–20/min; Blood Pressure 100–129 / 60–80 mmHg; SpO2 95–100%; Temp 36.5–37.3 C. Know exact Critical Red Flags that mean STOP routine work and escalate to RN immediately: BP >= 180/110 or < 90/60 mmHg; Pulse < 50 or > 110 bpm; Breaths < 12 or > 24/min; SpO2 < 90%; Temp >= 38.0 C or < 35.0 C.",
        fieldExample:
          "If BP measures 186/112 mmHg and Temp reads 38.3 C, NEVER alter the numbers to avoid panicking the family and NEVER diagnose malaria. Write the exact numbers and call the Supervising RN right away.",
        keyTakeaways: [
          "Normal adult: HR 60–100, RR 12–20, BP 100–129/60–80, SpO2 95–100%, Temp 36.5–37.3 C.",
          "Log exact readings factually. Never soften abnormal numbers or diagnose illnesses.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Dark-Skin Oxygen Cues & Key Warning Observations",
        readTimeMins: 26,
        lessonBody:
          "In darker-skinned clients, low oxygen shows as an ashen, dusky gray, or pale tone inside the lower eyelids, tongue, inner cheeks, and fingernail beds—always check alongside SpO2. Also observe and report (never diagnose): swollen ankles/feet (edema), UTI warning clues (burning, frequent urination, strong dark urine, or sudden new confusion), and low-blood-sugar clues (hypoglycemia: shaking, cold sweat, sudden hunger, pale skin, confusion). Stay beside the client and escalate to the Supervising RN immediately—let the RN decide any treatment.",
        fieldExample:
          "Seeing SpO2 dip to 88% with dusky eyelids, you sit the client upright and escalate. On another morning, noticing puffy shiny ankles (edema) or sudden shaking and sweating before lunch, you log exact facts without diagnosing and call the Supervising RN immediately.",
        keyTakeaways: [
          "Check inner eyelids, mouth lining, tongue, and nailbeds for dusky gray/ashen pallor.",
          "Report swollen ankles (edema), UTI clues (burning, frequency, sudden confusion), and low-blood-sugar clues (shaking, sweating, confusion).",
          "Observe and report only—never diagnose illness or change insulin/pills.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T2-3A",
        topicLabel: "Radial Pulse Technique",
        questionText:
          "How should you measure a client's wrist pulse so irregular beats are never missed?",
        options: [
          { optionKey: "A", text: "Use your thumb for 10 seconds and multiply by 6." },
          { optionKey: "B", text: "Use your index and middle fingers (never thumb) and count for 60 full seconds." },
          { optionKey: "C", text: "Press flat with your palm over their shirt." },
          { optionKey: "D", text: "Ask the client to guess their heartbeat." },
        ],
        correctOptionKey: "B",
        rationale:
          "Index/middle fingers avoid thumb pulse interference, and a 60-second count reveals irregular beats.",
      },
      {
        id: "PC-T2-3B",
        topicLabel: "Observation vs Diagnosis",
        questionText:
          "You record BP 186/112 mmHg and Temp 38.3 C. What should you tell the client's family and log in the app?",
        options: [
          { optionKey: "A", text: "Tell them he has acute typhoid and hypertension and will need antibiotics tonight." },
          { optionKey: "B", text: "Write exact measured readings with zero diagnosis, rest him comfortably seated, and escalate to the Supervising RN right away." },
          { optionKey: "C", text: "Write 140/85 mmHg so nobody gets upset." },
          { optionKey: "D", text: "Check again only tomorrow morning." },
        ],
        correctOptionKey: "B",
        rationale:
          "Write exact readings and call the RN right away. Never alter numbers or diagnose illness.",
      },
    ],
  },

  "t2-home-hazards-firstaid": {
    courseId: "t2-home-hazards-firstaid",
    tierId: "TIER_2",
    weekLabel: "Week 8 of 16",
    weekNumber: 8,
    recommendedDays: 7,
    estimatedHours: 6,
    subjectSummary:
      "Run daily fall-hazard room checks, support safe night lighting, handle minor skin scrapes simply, and follow strict do-not-lift post-fall safety steps.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Daily Home Hazard & Bathroom Grab-Bar Audits",
        readTimeMins: 20,
        lessonBody:
          "Most elder falls happen at home over small overlooked items. Walk hallways, bedrooms, and bathrooms every morning: tape down or remove loose throw rugs, coil dangling phone/fan cords safely away from feet, dry damp bathroom tiles immediately, check toilet grab bars for tightness, and confirm working nightlights between bed and toilet.",
        fieldExample:
          "Arriving at 6:00 PM for an evening shift, you spot a burnt hallway bulb near the toilet and loose extension wires near the armchair. Fixing hazards before dusk prevents midnight falls.",
        keyTakeaways: [
          "Secure loose mats, clear trailing electrical cords, and dry wet bathroom floors.",
          "Verify hallway and toilet nightlights before evening rest.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Post-Fall Rule: Keep Still & Never Lift Painful Falls",
        readTimeMins: 25,
        lessonBody:
          "If you find a client on the floor after a fall, especially holding their hip, thigh, back, neck, or head in pain, DO NOT try to lift or drag them back into bed. Moving an unseen hip or neck break can cause permanent injury. Speak softly, keep them still and covered with a warm blanket where they lie, check breathing and alertness, and call the Supervising RN (0806 214 6613) + 112 right away and log it in Security Desk.",
        fieldExample:
          "You hear a thud and find Madam on the tiles holding her left hip. You kneel calmly beside her, tuck a warm wrapper over her without moving her leg, and call RN + 112 at once.",
        keyTakeaways: [
          "Never lift a fallen client complaining of hip, neck, back, or head pain.",
          "Keep warm and still in place, call RN & 112, and file a Security Desk report.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Urgent Red Flags, Fire Safety & Oxygen Mask Limits",
        readTimeMins: 26,
        lessonBody:
          "For tiny external kitchen nicks, rinse gently with cool running water and apply light pressure with a clean dry cloth (no toothpaste, herbs, or powders). Call 112 + VACS RN (0806 214 6613) immediately for: heart attack warning signs (chest/arm/jaw pain, breathlessness, cold sweat), severe allergic reaction signs (face/lip/tongue swelling, hives, trouble breathing—NEVER give allergy pills), or home fire (raise alarm, evacuate if safe, never re-enter). If an RN-approved oxygen mask slips off, gently re-seat it ONLY if trained/approved, check comfort and breathing, NEVER change the L/min dial, and report it. Log every fall or near-miss in Security Desk.",
        fieldExample:
          "When a client's lips swell minutes after a meal, you give NO pill, keep them upright calmly, and call 112 + RN immediately. If an oxygen mask slips onto a cheek, you reposition gently only if RN-approved—never touching the flow knob.",
        keyTakeaways: [
          "Clean minor scrapes with water and dry cloth only; log falls/near-misses in Security Desk.",
          "Heart attack, severe allergy, or home fire: act safely and call 112 + RN immediately; give NO pills and never re-enter fire.",
          "Dislodged oxygen mask: reposition gently ONLY if RN-approved/trained, never adjust L/min dial, and report.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T2-4A",
        topicLabel: "Post-Fall Response",
        questionText:
          "You enter the parlor and find your client sitting on the tiles holding their right hip in severe pain. First step?",
        options: [
          { optionKey: "A", text: "Lift them onto the sofa right away so they feel dignified." },
          { optionKey: "B", text: "Keep them still and warm right where they are without lifting, and alert Supervising RN + 112 plus file Security Desk." },
          { optionKey: "C", text: "Rub the painful hip with warm balm and tell them to walk." },
          { optionKey: "D", text: "Wait until housekeeping is done before making calls." },
        ],
        correctOptionKey: "B",
        rationale:
          "Lifting a client with hip or spine pain risks making a broken bone worse. Keep them still and call for help.",
      },
      {
        id: "PC-T2-4B",
        topicLabel: "Home Hazard Audit",
        questionText:
          "Which quick daily routine prevents indoor falls for an older adult moving to the toilet at night?",
        options: [
          { optionKey: "A", text: "Leaving hallway lights off to save power and tucking cords under loose rugs." },
          { optionKey: "B", text: "Keeping walkways clear of cords/mats, keeping bathroom floors dry, and testing working nightlights." },
          { optionKey: "C", text: "Polishing bedroom tiles with wax." },
          { optionKey: "D", text: "Placing stools in the middle of the doorway." },
        ],
        correctOptionKey: "B",
        rationale:
          "Lit clear dry pathways prevent most night-time indoor falls.",
      },
    ],
  },

  "t2-new-topics": {
    courseId: "t2-new-topics",
    tierId: "TIER_2",
    weekLabel: "Week 8 · Video Recap",
    weekNumber: 8,
    recommendedDays: 1,
    estimatedHours: 1,
    subjectSummary:
      "Quick video recap of Level 2 walker/gait-belt support, weak-side dressing, warning signs, oxygen mask limits, catheter observation, and medication refusal.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Walker, Gait Belt & Weak-Side Dressing",
        readTimeMins: 5,
        lessonBody:
          "With a walker and gait belt, stand on the client's weaker side, keep the walker in front, and never pull the client up by the arms. During dressing, protect comfort and dignity by dressing the weak side first and undressing the weak side last.",
        fieldExample:
          "Helping a post-stroke client put on a shirt: slip the weak sleeve on first, then the strong arm.",
        keyTakeaways: [
          "Stand on weaker side, keep walker in front, never pull by arms.",
          "Dress weak side first, undress weak side last.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Warning Signs: Observe & Report (No Diagnosis)",
        readTimeMins: 5,
        lessonBody:
          "Observe and report swollen ankles, frequent or burning urination, sudden confusion, shaking, sweating, chest or arm pain, face swelling, or difficulty breathing. These are warning signs—not diagnoses. Escalate right away to your RN Supervisor (and 112 for emergencies).",
        fieldExample:
          "Report 'both ankles swollen and shiny since morning' instead of naming an illness.",
        keyTakeaways: [
          "Observe and report warning signs objectively—never diagnose.",
          "Call 112 + RN immediately for chest/arm pain, face swelling, or breathing trouble.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Oxygen Mask, Catheter Bag & Medication Refusal",
        readTimeMins: 5,
        lessonBody:
          "If an oxygen mask slips off, reposition ONLY as trained, check comfort, and report at once—never adjust the L/min dial. For a catheter, keep the bag below bladder height with unkinked tubing and never insert or remove it. If a client refuses medication, never force it—document objectively and inform the RN and family.",
        fieldExample:
          "When a client declines a tablet reminder, log the time calmly and call the RN and family.",
        keyTakeaways: [
          "Oxygen mask: reposition only as trained and report at once.",
          "Catheter: observation only; bag below bladder and unkinked.",
          "Medication refusal: never force; document and inform RN + family.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T2-5A",
        topicLabel: "Weak-Side Dressing",
        questionText: "What is the right dressing rule for a client with one weak arm?",
        options: [
          { optionKey: "A", text: "Dress weak side first and undress weak side last." },
          { optionKey: "B", text: "Pull both arms above the head together." },
          { optionKey: "C", text: "Undress weak side first always." },
          { optionKey: "D", text: "Pull firmly on the weak wrist." },
        ],
        correctOptionKey: "A",
        rationale: "Dress the weak side first and undress it last to prevent pain and protect dignity.",
      },
      {
        id: "PC-T2-5B",
        topicLabel: "Catheter Observation",
        questionText: "Which action is SAFE when caring for a client with a urinary catheter?",
        options: [
          { optionKey: "A", text: "Removing and replacing the catheter tube yourself." },
          { optionKey: "B", text: "Keeping the bag below bladder height with unkinked tubing and reporting changes." },
          { optionKey: "C", text: "Hanging the bag above the chest." },
          { optionKey: "D", text: "Flushing the tubing with tap water." },
        ],
        correctOptionKey: "B",
        rationale: "Caregivers observe only—never insert, remove, or flush a catheter.",
      },
    ],
  },

  // =========================================================================
  // LEVEL 3: SCA I (Weeks 9 - 12)
  // =========================================================================
  "t3-dementia-cognitive": {
    courseId: "t3-dementia-cognitive",
    tierId: "TIER_3",
    weekLabel: "Week 9 of 16",
    weekNumber: 9,
    recommendedDays: 7,
    estimatedHours: 7,
    subjectSummary:
      "Guide older adults with memory changes gently through sundowning hours using validation, calm light, simple prompts, and safe compound exit checks.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Understanding Sundowning & Calm Validation",
        readTimeMins: 25,
        lessonBody:
          "Late afternoon shadows (4:00 to 7:00 PM WAT) often trigger 'sundowning' confusion in memory-care clients, like restlessness, pacing, or wanting to 'go home' or catch a bus. Never argue facts ('Mama, you have lived here 30 years!') and never lock someone inside a room. Instead, validate the feeling warmly ('You want to make sure your family is safe'), speak softly at eye level, and gently offer warm tea or familiar photo albums.",
        fieldExample:
          "At 5:30 PM, Mama packs her wrapper for a bus to Aba. You smile calmly, acknowledge how important family visits feel, hand her a warm mug of tea near calm light, and sit quietly beside her.",
        keyTakeaways: [
          "Validate emotions calmly rather than arguing forgotten dates or places.",
          "Never restrain hands or lock bedroom doors.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Simple One-Step Prompts & Visual Calm",
        readTimeMins: 25,
        lessonBody:
          "Loud televisions, shiny glare on tiles, and long 4-part instructions overwhelm an aging brain. Switch off noisy TV channels during care routines, close curtains softly against evening glare, use gentle warm voice speed, and offer short one-step cues ('Let's put on your slippers' before offering the next step). Give unhurried space if a client refuses an optional task.",
        fieldExample:
          "Instead of shouting three bathing steps across the parlor, you mute the TV, step beside Papa at eye level, and gently offer one warm towel at a time.",
        keyTakeaways: [
          "Lower loud noise/glare and offer one calm step at a time.",
          "Pause non-urgent tasks if refusal escalates; return warmly in 10 minutes.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Discreet Safety, Low-Mood Signs & Wandering Prevention",
        readTimeMins: 24,
        lessonBody:
          "Protect clients who pace or try exits without humiliating or trapping them. Verify front doors and compound gates stay discreetly secured according to family safety plans, stay within calm sightlines when pacing happens, log exact afternoon triggers, and never give leftover sleeping pills. Also watch for lasting depression or low-mood signs—withdrawal, crying, poor eating, refusing favorite routines, or hopeless comments. Offer warm patient company without lecturing, and notify the Supervising RN and family promptly.",
        fieldExample:
          "Checking gate latches unobtrusively before 5:00 PM keeps Mama safe. When she later cries quietly for days and stops eating breakfast, you sit beside her kindly and report these factual mood changes to the Supervising RN right away.",
        keyTakeaways: [
          "Verify compound/front exit safety unobtrusively without restraints.",
          "Watch for lasting sadness, withdrawal, or appetite loss and notify the Supervising RN.",
          "Never use unprescribed sleeping pills or physical holds.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T3-1A",
        topicLabel: "Sundowning Care",
        questionText:
          "At 5:30 PM WAT, a memory-care client grows restless and tries opening the front door saying she must catch a bus to Aba. Best action?",
        options: [
          { optionKey: "A", text: "Lock her in the bedroom and insist loudly she is wrong." },
          { optionKey: "B", text: "Validate her feeling calmly, lower harsh TV noise, redirect gently toward warm tea or photos, confirm door safety, and log the trigger." },
          { optionKey: "C", text: "Hold both her wrists tightly in an armchair." },
          { optionKey: "D", text: "Give an unapproved sleeping tablet." },
        ],
        correctOptionKey: "B",
        rationale:
          "Warm validation + low stimulation + gentle redirection stops wandering agitation safely without restraints.",
      },
      {
        id: "PC-T3-1B",
        topicLabel: "Environmental Calm",
        questionText:
          "When a client with memory loss loudly refuses afternoon grooming, what helps restore peace first?",
        options: [
          { optionKey: "A", text: "Speak louder and push ahead faster." },
          { optionKey: "B", text: "Pause non-urgent grooming, lower room TV/noise, give calm space, and speak gently in short one-step phrases." },
          { optionKey: "C", text: "Call neighbors in to force cooperation." },
          { optionKey: "D", text: "Hold their shoulders down firmly." },
        ],
        correctOptionKey: "B",
        rationale:
          "Lowering sensory load and pausing non-urgent chores de-escalates refusal respectfully.",
      },
    ],
  },

  "t3-behavioral-deescalation": {
    courseId: "t3-behavioral-deescalation",
    tierId: "TIER_3",
    weekLabel: "Week 10 of 16",
    weekNumber: 10,
    recommendedDays: 7,
    estimatedHours: 7,
    subjectSummary:
      "Spot hidden physical causes behind sudden agitation, like thirst, fever, dark urine, or severe blood pressure, and call for help right away.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Why Sudden Behavior Shifts Are Physical Warning Clues",
        readTimeMins: 25,
        lessonBody:
          "Never shrug off sudden new confusion, shouting at mirrors, or evening refusal in a normally gentle elder as 'just old age.' In older adults, sudden behavior flips often point to physical discomfort: unrecognized pain, extreme thirst/dehydration, constipation, high blood pressure headache, fever, or a urinary tract infection (UTI) marked by scant dark amber urine.",
        fieldExample:
          "Papa Bernard is usually calm, yet refuses lunch and snaps at voices. Checking his logs reveals he passed only 100 mL dark amber urine and has a 38.1 C temperature, which is a clear sign for RN review!",
        keyTakeaways: [
          "Sudden confusion + dark amber urine + fever = immediate physical warning, not 'normal aging'.",
          "Never restrict drinking water or offer home leftover antibiotics.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "De-escalation Room Steps & Safe Distance",
        readTimeMins: 20,
        lessonBody:
          "When sudden anger flares, protect safety first without confrontation: step back slightly to give personal space, gently move hot kettles, scissors, or heavy glass objects out of easy reach, keep room exits unobstructed for yourself, speak calmly without pointing fingers, and check comfort basics (toileting need, hunger, room heat) once breathing slows.",
        fieldExample:
          "Moving a hot tea flask gently aside while staying calm and steady prevents accidental burns during sudden agitation.",
        keyTakeaways: [
          "Pause chores, secure hot or sharp items calmly, and give breathing space.",
          "Check comfort needs, temperature, and hydration logs objectively.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "High-BP Headache & Vision Red Flags",
        readTimeMins: 25,
        lessonBody:
          "Severe restlessness or sudden headache paired with visual changes ('dark spots,' flashing lights, blurred sight) can mean Hypertensive Crisis (BP >= 180/110 mmHg). Measure cuff readings cleanly while seated, stay beside the client, NEVER lay them flat head-down or give extra morning tablets, and call the Supervising RN immediately stating the exact BP reading and headache/vision symptoms.",
        fieldExample:
          "Chief Emeka in Works Layout reports dark spots and BP reads 188/114 mmHg. You keep him comfortably upright seated and phone the RN immediately.",
        keyTakeaways: [
          "BP >= 180/110 + headache or dark vision spots = urgent RN escalation.",
          "Keep seated safely; never lay flat with raised feet or double medication doses.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T3-2A",
        topicLabel: "Confusion & Dark Urine",
        questionText:
          "A normally gentle 82-year-old suddenly becomes confused, agitated, and passes scant dark amber urine with Temp 38.1 C. What should you do?",
        options: [
          { optionKey: "A", text: "Tell the family it is harmless old age and cut back drinking water." },
          { optionKey: "B", text: "Calm the space, log exact temperature and dark urine mL without diagnosing, and immediately escalate to the Supervising RN." },
          { optionKey: "C", text: "Force evening shower tasks before calling anyone." },
          { optionKey: "D", text: "Give leftover family antibiotics." },
        ],
        correctOptionKey: "B",
        rationale:
          "Sudden confusion, dark concentrated urine, and fever need prompt RN checks. Never limit fluids or give home medicines.",
      },
      {
        id: "PC-T3-2B",
        topicLabel: "Hypertensive Warning",
        questionText:
          "A client complains of throbbing headache and dark spots in vision; BP reads 188/114 mmHg. Correct response?",
        options: [
          { optionKey: "A", text: "Lay him flat with legs raised on two pillows." },
          { optionKey: "B", text: "Keep him seated comfortably, stay beside him, give no extra tablets, and alert the Supervising RN immediately with BP 188/114." },
          { optionKey: "C", text: "Give an extra morning blood pressure pill." },
          { optionKey: "D", text: "Finish vacuuming first." },
        ],
        correctOptionKey: "B",
        rationale:
          "A severe BP spike with vision symptoms is a crisis. Stay beside the seated client and call for help right away.",
      },
    ],
  },

  "t3-chronic-routine": {
    courseId: "t3-chronic-routine",
    tierId: "TIER_3",
    weekLabel: "Week 11 of 16",
    weekNumber: 11,
    recommendedDays: 7,
    estimatedHours: 8,
    subjectSummary:
      "Manage post-surgery calf warnings, home oxygen dial guardrails, warning vs. critical BP/pulse/temp thresholds, and safe stroke-side movement.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Post-Hospital Recovery & Never Massaging Sore Calves",
        readTimeMins: 25,
        lessonBody:
          "Clients returning home within days after hip or knee surgery face high clot risks when sitting long hours. Never massage a warm, swollen, or sore calf muscle, because rubbing could move a deep clot toward the lungs. If a post-surgery client has calf soreness along with sudden trouble breathing (for example, RR 28/min, SpO2 88%, low BP), keep them seated upright calmly, touch NO calf or oxygen dials, and call RN + 112 right away.",
        fieldExample:
          "Five days after knee surgery, Mama has a tight sore calf and suddenly breathes fast at 28/min. You keep her seated still (no leg massage!) and dial RN + 112 right away.",
        keyTakeaways: [
          "NEVER massage a painful, swollen, or warm calf. Rest calmly and call the RN.",
          "Post-surgery sudden breathlessness + low SpO2 requires urgent 112 + RN escalation.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Strict Oxygen Concentrator & Insulin Guardrails",
        readTimeMins: 25,
        lessonBody:
          "Oxygen is treated like a prescribed medicine. Even if a breathless client begs you to turn their home concentrator dial up from 2 L/min to 5 L/min, DO NOT change oxygen flow settings on your own. High uncontrolled oxygen can harm certain chronic lung clients! Sit them upright, check nasal tubing is not kinked, and call the Supervising RN right away. Likewise, never draw up or adjust insulin units.",
        fieldExample:
          "Checking that tubing is unpinched and sitting Papa upright while calling 0806 214 6613 keeps breathing support completely within safe non-medical limits.",
        keyTakeaways: [
          "NEVER adjust oxygen concentrator L/min dials independently.",
          "Check tubing kinks, raise head upright, and call Supervising RN.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "2-Hour Turns, Diabetes Cues, Refusal & Warning Zones",
        readTimeMins: 32,
        lessonBody:
          "Bridge daily routine care to Level 4 bedbound safety: reposition clients who cannot turn themselves at least every 2 hours to prevent pressure sores. For clients with diabetes, watch for low-blood-sugar clues (shaking, cold sweat, pale skin, sudden confusion) and escalate to the Supervising RN immediately—never adjust insulin units. On medication refusal, never coerce, force, or hide pills; record exact times and facts and notify RN + family. Know Warning numbers (BP 130–139 / 81–89, Temp 37.5–37.9 C, Pulse 50–59 or 101–110) versus Critical Red Flags (BP < 90/60 or >= 180/110, Temp >= 38.0 C or < 35.0 C, Pulse < 50 or > 110).",
        fieldExample:
          "Counting a 44 bpm uneven pulse, you record 44 bpm truthfully and call the RN. For a bed-resting client, you log a gentle turn every 2 hours.",
        keyTakeaways: [
          "Reposition limited-mobility or bedbound clients at least every 2 hours.",
          "Escalate shaking, sweating, or sudden confusion (low-blood-sugar clues) right away—never change insulin.",
          "Log medication refusals factually without forcing or hiding pills; notify RN + family.",
          "Pulse < 50, Temp >= 38.0 C, and uneven beats demand immediate RN alert.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T3-3A",
        topicLabel: "Oxygen Guardrail",
        questionText:
          "A client feels slightly breathless and asks you to turn up the oxygen concentrator knob from 2 L/min to 6 L/min. Required step?",
        options: [
          { optionKey: "A", text: "Turn it up to 6 L/min immediately." },
          { optionKey: "B", text: "Never adjust oxygen flow dials yourself; help them sit upright at 90 degrees and call the Supervising RN right away." },
          { optionKey: "C", text: "Switch the oxygen concentrator off." },
          { optionKey: "D", text: "Ask the gate guard to turn the knob." },
        ],
        correctOptionKey: "B",
        rationale:
          "Caregivers must never alter oxygen settings independently; raise upright and escalate to RN.",
      },
      {
        id: "PC-T3-3B",
        topicLabel: "Post-Surgery Escalation",
        questionText:
          "A client 5 days home after knee surgery has right calf soreness and suddenly breathes fast (RR 28/min, SpO2 88%). What must you NEVER do?",
        options: [
          { optionKey: "A", text: "Keep them seated calmly upright." },
          { optionKey: "B", text: "Massage the sore calf or walk them around the room." },
          { optionKey: "C", text: "Escalate RR 28 and SpO2 88% to VACS RN + 112 immediately." },
          { optionKey: "D", text: "Prepare compound gate access." },
        ],
        correctOptionKey: "B",
        rationale:
          "Massaging a sore calf after surgery can move a clot. Keep the leg still, sit them upright, and call for help fast.",
      },
    ],
  },

  "t3-family-handover": {
    courseId: "t3-family-handover",
    tierId: "TIER_3",
    weekLabel: "Week 12 of 16",
    weekNumber: 12,
    recommendedDays: 7,
    estimatedHours: 6,
    subjectSummary:
      "Lead urgent RN calls with SBAR Situation first, run complete Day-7 Live-In shift handovers, and guide family questions professionally.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Opening Urgent Calls with SBAR Situation First",
        readTimeMins: 20,
        lessonBody:
          "During emergencies, every second counts. SBAR means: S is Situation (state the client name and the worst reading or sign in your VERY FIRST sentence); B is Background (recent surgery, allergies, recent changes); A is Assessment (all measured vitals and visible cues); R is Recommendation (ask for urgent RN review or 112 help). Never waste the first 30 seconds describing chores finished.",
        fieldExample:
          "'Hello Nurse Eunice, this is Amaka with Chief Nwosu. His BP just read 192/114 mmHg with severe headache and dark spots.' Urgent clarity in 8 seconds.",
        keyTakeaways: [
          "Lead SBAR emergency calls with Client Name + Top Critical Number FIRST.",
          "Follow quickly with Background, full readings, and immediate action request.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Structured Day-7 & 12-Hour Shift Handovers",
        readTimeMins: 20,
        lessonBody:
          "Before releasing any single-staff shift lock or ending a 7-day Live-In block, complete a full Shift Handover entry. Include exact latest readings, meal percentages, water mL total, mobility notes (e.g., dizzy on sitting?), mood/sundowning triggers, and pending RN messages. Walk incoming relief staff through room safety items before signing out.",
        fieldExample:
          "Never drop a brief 'Client was ok, bye' note or leave hours early before relief arrives. A clear handover prevents repeated mistakes.",
        keyTakeaways: [
          "Log objective readings, meal %, mL, triggers, and safety notes before lock release.",
          "Brief incoming caregivers calmly at shift handover.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Warm, Bounded Family Updates",
        readTimeMins: 20,
        lessonBody:
          "Adult children abroad or in Lagos rely heavily on clear daily feedback. Share factual observations openly with approved family contacts (meals eaten, water mL, walks, measured BP/temp readings). When relatives ask medical questions, like whether to double blood pressure tablets or stop insulin, warmly share the exact readings and connect them with the VACS Supervising RN and client doctor.",
        fieldExample:
          "An adult son calls asking if Mama's tablets should double tomorrow. You read him today's exact BP readings calmly and link him straight to the Supervising RN.",
        keyTakeaways: [
          "Share factual care notes clearly with authorized relatives.",
          "Route every medication-change or diagnosis question to the RN and doctor.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T3-4A",
        topicLabel: "SBAR Call Opening",
        questionText:
          "When calling the VACS Supervising RN using SBAR during an urgent change, what belongs in your very first sentence?",
        options: [
          { optionKey: "A", text: "How cleanly you mopped the kitchen today." },
          { optionKey: "B", text: "Client's full name and the most critical abnormal reading or safety sign right away." },
          { optionKey: "C", text: "Your next month's holiday schedule." },
          { optionKey: "D", text: "A guess at which prescription drug is best." },
        ],
        correctOptionKey: "B",
        rationale:
          "SBAR opens directly with Situation: who the client is and the most urgent finding.",
      },
      {
        id: "PC-T3-4B",
        topicLabel: "Family Question Boundaries",
        questionText:
          "A client's son phones asking whether to double his mother's evening tablet dose. How should an SCA I reply?",
        options: [
          { optionKey: "A", text: "Tell him to double it for three days." },
          { optionKey: "B", text: "Give the exact recorded BP readings objectively and connect him with the Supervising RN and client's doctor." },
          { optionKey: "C", text: "Promise his mother needs no more medicines." },
          { optionKey: "D", text: "Refuse to share any meal or observation log." },
        ],
        correctOptionKey: "B",
        rationale:
          "SCA staff share factual logs and route all dosing decisions straight to licensed clinicians.",
      },
    ],
  },

  "t3-new-topics": {
    courseId: "t3-new-topics",
    tierId: "TIER_3",
    weekLabel: "Week 12 · Video Recap",
    weekNumber: 12,
    recommendedDays: 1,
    estimatedHours: 1,
    subjectSummary:
      "Quick video recap of Level 3 low-mood/depression support, 2-hour repositioning, and urgent sudden-confusion reporting.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Low Mood & Depression Support",
        readTimeMins: 5,
        lessonBody:
          "For signs of low mood or depression, listen kindly, offer steady support, keep daily routines and soft daylight, and notify your RN Supervisor. Never leave a distressed client alone with safety risk.",
        fieldExample:
          "Sit calmly beside a tearful client, open curtains gently for natural daylight, and alert your RN Supervisor.",
        keyTakeaways: [
          "Listen, support, keep routine and daylight, and notify RN Supervisor.",
          "Never leave a distressed client alone with risk.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Reposition Every 2 Hours",
        readTimeMins: 5,
        lessonBody:
          "Change position every 2 hours for clients who cannot move themselves. Check bony skin points each time, keep heels floated off the mattress with soft pillows, and log every turn.",
        fieldExample:
          "Record each turn time (e.g., 10:00 AM left side, 12:00 PM back, 2:00 PM right side) with heel and skin checks.",
        keyTakeaways: [
          "Reposition every 2 hours, check skin each time, float heels, and record it.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Sudden Confusion = Urgent Report",
        readTimeMins: 5,
        lessonBody:
          "Sudden new confusion may signal infection, low blood sugar, dehydration, or another emergency. Never ignore it—observe facts, report immediately to the RN Supervisor, and follow RN direction.",
        fieldExample:
          "A normally calm client suddenly seems lost and agitated before lunch: call the RN immediately with exact observations.",
        keyTakeaways: [
          "Sudden confusion can mean infection, low sugar, or dehydration—report immediately.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T3-5A",
        topicLabel: "Repositioning Interval",
        questionText: "How often should you reposition a client who cannot turn themselves?",
        options: [
          { optionKey: "A", text: "Once per 12-hour shift" },
          { optionKey: "B", text: "Every 2 hours with skin checks and floated heels" },
          { optionKey: "C", text: "Once a day before breakfast" },
          { optionKey: "D", text: "Only when redness appears" },
        ],
        correctOptionKey: "B",
        rationale: "Every 2 hours with skin checks and heel offloading protects fragile skin.",
      },
      {
        id: "PC-T3-5B",
        topicLabel: "Sudden Confusion",
        questionText: "What can sudden confusion signal in an older adult?",
        options: [
          { optionKey: "A", text: "Infection, low blood sugar, dehydration, or another emergency needing prompt RN review" },
          { optionKey: "B", text: "Nothing worth logging" },
          { optionKey: "C", text: "Normal aging that never needs reporting" },
          { optionKey: "D", text: "Time to restrict drinking water" },
        ],
        correctOptionKey: "A",
        rationale: "Sudden confusion is always an urgent escalation trigger—report immediately.",
      },
    ],
  },

  // =========================================================================
  // LEVEL 4: SCA II (Weeks 13 - 16)
  // =========================================================================
  "t4-bedbound-skin": {
    courseId: "t4-bedbound-skin",
    tierId: "TIER_4",
    weekLabel: "Week 13 of 16",
    weekNumber: 13,
    recommendedDays: 6,
    estimatedHours: 7,
    subjectSummary:
      "Lead 2-hour bedbound draw-sheet turning, heel offloading, smooth dry bedding, and immediate RN escalation for blisters or skin breakdown.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Scheduled 2-Hour Turns & Draw-Sheet Protection",
        readTimeMins: 25,
        lessonBody:
          "Bedbound clients develop painful pressure wounds quickly when bony spots press against damp or wrinkled mattresses. Turn bedbound clients at least every 2 hours following a rotating schedule (left side, back, right side). Never drag heels or hips across mattress cloth. Use soft draw sheets so skin slides smoothly without tearing.",
        fieldExample:
          "With a co-worker or careful draw-sheet lift, you roll Papa smoothly onto his side, place pillows neatly behind his back and between knees, and log the turn time.",
        keyTakeaways: [
          "Turn bedbound clients every 2 hours using smooth draw-sheet support.",
          "Never drag fragile skin across sheets.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Floating Heels & Monitoring All Bony Pressure Points",
        readTimeMins: 25,
        lessonBody:
          "At every turn and brief check, inspect the lower back (sacrum), heels, hips, shoulder blades, and elbows. Keep bedsheets bone-dry and stretched completely free of creases. Float heels slightly above the mattress using a soft pillow tucked smoothly beneath the calves. Never leave bare heels grinding against mattress seams.",
        fieldExample:
          "After changing damp underpads, you smooth every sheet crease and tuck a soft pillow under Mama's calves so both heels float freely off the sheet.",
        keyTakeaways: [
          "Inspect sacrum, heels, hips, and elbows every turn.",
          "Float heels cleanly off the mattress and eliminate linen creases.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Blister Rules & Unconscious Oral Care",
        readTimeMins: 24,
        lessonBody:
          "If you discover a blister, open skin break, foul odor, or skin redness paired with fever (e.g., 38.5 C) and rapid breathing, NEVER pop the blister, apply hot water bottles, or sprinkle unprescribed powders. Offload pressure gently onto dry smooth linens and call the RN immediately. When giving oral care to an unconscious or very drowsy bedbound client, turn the head gently to the side, use a soft sponge swab dampened with minimal water (squeezed nearly dry—never pour free liquid), and stop immediately to report coughing or changes.",
        fieldExample:
          "When cleaning dry lips for an unconscious bedbound client, you gently turn his head to the side and dab with a barely damp soft sponge swab so zero liquid drips toward the airway.",
        keyTakeaways: [
          "Leave blisters intact; keep linens dry and pressure off the area.",
          "Unconscious oral care: head turned to the side, soft sponge swab, minimal water only.",
          "Escalate skin breakdown, fever, or rapid breathing to the RN at once.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T4-1A",
        topicLabel: "Bedbound Skin Care",
        questionText:
          "During a 2-hour turn on a bedbound client, you find a new blister on the lower back, wet sheets, Temp 38.5 C, and RR 26/min. Exact SCA II step?",
        options: [
          { optionKey: "A", text: "Pop the blister cleanly and sprinkle leftover antibiotic powder." },
          { optionKey: "B", text: "Draw-sheet turn off the blister onto dry smooth linens, raise bed head slightly for breathing ease, and call Supervising RN immediately with Temp 38.5 C and RR 26." },
          { optionKey: "C", text: "Place a hot water bottle against the blister." },
          { optionKey: "D", text: "Drag the client flat across the mattress." },
        ],
        correctOptionKey: "B",
        rationale:
          "Never pierce blisters or use unapproved powders. Keep pressure off, change wet linens, and call the RN right away for fever or fast breathing.",
      },
      {
        id: "PC-T4-1B",
        topicLabel: "Skin Pressure Points",
        questionText:
          "Which bony areas require routine skin inspection during every bedbound repositioning turn?",
        options: [
          { optionKey: "A", text: "Only palms and hair once every 3 months." },
          { optionKey: "B", text: "Lower back (sacrum), heels, hips, and elbows every turn to catch early redness early." },
          { optionKey: "C", text: "Fingernails only." },
          { optionKey: "D", text: "Inspection is unnecessary when blankets are thick." },
        ],
        correctOptionKey: "B",
        rationale:
          "Sacrum, heels, hips, and elbows carry the highest bed pressure risk.",
      },
    ],
  },

  "t4-palliative-companion": {
    courseId: "t4-palliative-companion",
    tierId: "TIER_4",
    weekLabel: "Week 14 of 16",
    weekNumber: 14,
    recommendedDays: 6,
    estimatedHours: 7,
    subjectSummary:
      "Provide calm dignified end-of-life comfort, safe moistened oral lip swabs when drowsy, steady family support, and clear legal/clinical boundaries.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Dignified Bedside Presence & Cultural Sensitivity",
        readTimeMins: 25,
        lessonBody:
          "In end-of-life companion care, your quiet calm sets the tone for the entire home. Soften bright overhead bulbs, keep voices unhurried, honor family prayer, hymns, or cultural traditions peacefully, align pillows gently to ease breathing comfort, and reassure anxious relatives calmly while staying present.",
        fieldExample:
          "Relatives sit quietly anxious by the bed. You align pillows softly beneath Papa's shoulders, dim harsh light, and guide family calmly while keeping the bedside serene.",
        keyTakeaways: [
          "Keep bedroom lighting soft, peaceful, and culturally respectful.",
          "Support anxious relatives gently without making medical promises.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Oral Comfort Swab Safety for Drowsy Clients",
        readTimeMins: 20,
        lessonBody:
          "When a frail palliative client turns very drowsy or unresponsive, swallowing reflexes fade. NEVER pour cups of water, tea, or solid food into an unresponsive or half-awake mouth, because liquid goes straight into the lungs! Keep dry lips comfortable by gently dabbing with a lightly damp oral comfort swab without dripping free water, and keep the head gently angled.",
        fieldExample:
          "Papa stops responding verbally and his lips look dry. You gently dab his lips with a lightly damp comfort swab (never pouring sips from a cup) and alert the RN.",
        keyTakeaways: [
          "Never pour drinks or push food into a drowsy or unresponsive mouth.",
          "Use lightly moistened oral comfort swabs only for lip moisture.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Strict Palliative Clinical & Legal Boundaries",
        readTimeMins: 20,
        lessonBody:
          "Even as a Senior Care Assistant II, VACS strictly maintains non-medical boundaries in end-of-life care. Never inject morphine or pain medications, never connect IV drips, and never pronounce death or sign legal family certificates. When noisy shallow breathing starts, distress builds, or responsiveness ends, call the VACS Supervising RN and the family's Personal Nurse/doctor immediately.",
        fieldExample:
          "Noticing cold hands, shallow noisy breaths, and non-response to voice, you maintain peaceful comfort and immediately telephone the Supervising RN and Personal Nurse.",
        keyTakeaways: [
          "Never inject pain drugs, insert drips, pronounce death, or sign legal forms.",
          "Call RN Supervisor and Personal Nurse at once for distress or unresponsiveness.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T4-2A",
        topicLabel: "Palliative Boundaries",
        questionText:
          "During palliative support, a frail client stops responding to voice and breathes shallowly while family gathers anxiously. Required SCA II action?",
        options: [
          { optionKey: "A", text: "Inject liquid pain medicine from the bedroom kit." },
          { optionKey: "B", text: "Keep peaceful bedside comfort, support family gently, and call Supervising RN and Personal Nurse without pronouncing death or injecting drugs." },
          { optionKey: "C", text: "Pour water into the client's mouth." },
          { optionKey: "D", text: "Sign a formal death declaration paper for the family." },
        ],
        correctOptionKey: "B",
        rationale:
          "Comfort presence + prompt RN/Personal Nurse call preserves dignity within strict non-medical boundaries.",
      },
      {
        id: "PC-T4-2B",
        topicLabel: "Oral Comfort Safety",
        questionText:
          "A drowsy, barely responsive client appears to have dry cracked lips. Safe comfort step?",
        options: [
          { optionKey: "A", text: "Pour half a glass of warm water slowly down their throat." },
          { optionKey: "B", text: "Use a lightly moistened lip/oral comfort swab with zero dripping liquid and inform the RN." },
          { optionKey: "C", text: "Feed solid oats quickly." },
          { optionKey: "D", text: "Ignore lip dryness completely." },
        ],
        correctOptionKey: "B",
        rationale:
          "Lightly moistened swabs protect comfort without aspiration danger.",
      },
    ],
  },

  "t4-emergency-triage": {
    courseId: "t4-emergency-triage",
    tierId: "TIER_4",
    weekLabel: "Week 15 of 16",
    weekNumber: 15,
    recommendedDays: 6,
    estimatedHours: 8,
    subjectSummary:
      "Lead high-stakes stabilization for FAST stroke signs, hypoxia (SpO2 < 90%), breathing depression (RR 8), cardiac/PE chest pain, low BP, and hypothermia.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "FAST Stroke Check & Gate Readiness",
        readTimeMins: 25,
        lessonBody:
          "Spot a sudden stroke fast using FAST: F is Face drooping on one side; A is Arm weakness or drift; S is Speech slurred or hard to follow; T is Time to call 112 and VACS RN (0806 214 6613) RIGHT NOW! Give NOTHING by mouth (no water, juice, aspirin, or BP pills), note the exact minute signs began, keep the airway safely supported, and ask estate security or relatives to unlock gates for emergency entry.",
        fieldExample:
          "Seeing sudden left facial droop and slurred speech at 10:12 AM WAT with BP 196/118, you note '10:12 AM onset,' withhold all water/pills, and call 112 + RN leading with FAST + BP.",
        keyTakeaways: [
          "FAST = Face drooping, Arm weakness, Speech difficulty, Time to call emergency/RN.",
          "Withhold food/water/pills, note exact onset time, and prepare gate access.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Breathing Emergencies: RR <= 8, SpO2 < 90% & PE Alerts",
        readTimeMins: 30,
        lessonBody:
          "Critical breathing triggers allow zero delay: (1) Opioid-linked drowsiness + RR 8/min; (2) SpO2 plunging below 90% (e.g., 84%) with flared nostrils; (3) Radiating chest pressure + cold sweat + HR 126 + low BP (possible heart/PE emergency). Keep client sitting upright at 90 degrees, NEVER leave them alone to sleep or wash laundry, NEVER massage calves or adjust oxygen dials, and lead SBAR calls with the worst vital sign.",
        fieldExample:
          "Finding SpO2 84% after hygiene in Irete, you raise the bed back upright at 90 degrees immediately, stay beside the client, and dial Dispatch leading with 'SpO2 84%.'",
        keyTakeaways: [
          "Raise upright at 90 degrees, stay beside the client continuously, and call 112 + RN.",
          "Lead immediately with RR 8, SpO2 84%, or chest pressure + BP 84/52.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "CPR Awareness, Post-Discharge Devices & Low BP / Hypothermia",
        readTimeMins: 30,
        lessonBody:
          "For an unresponsive client who is NOT breathing normally: check scene safety and responsiveness, call 112 + VACS RN (0806 214 6613) FIRST, and start chest compressions ONLY if you hold active CPR training/certification. Post-discharge devices are AWARENESS ONLY: if a client with a chest tube or home blood transfusion shows distress, chills, rash, fever, or breathing trouble, NEVER clamp, adjust, stop, or redress the device—call 112 + RN immediately. Also remember: on low BP (e.g., 86/54 mmHg), NEVER tilt the head down (Trendelenburg) without RN instruction; on Temp < 35.0 C (hypothermia), add gentle warm dry blankets (no hot bottles) and call the RN right away.",
        fieldExample:
          "If a nurse-supervised transfusion client suddenly gets chills and a rash while the nurse steps out, you stay calmly beside them, touch zero IV lines or bags, and summon the nurse + 112 right away.",
        keyTakeaways: [
          "Unresponsive & not breathing: call 112 + RN immediately; start CPR compressions ONLY if trained/certified.",
          "Chest tube or transfusion reaction (chills, rash, distress): NEVER clamp, stop, or dress—call 112 + RN at once.",
          "Never place hypotensive clients head-down (Trendelenburg) independently.",
          "Temp < 35.0 C = Critical Hypothermia -> gentle warm blankets + immediate RN alert.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T4-3A",
        topicLabel: "FAST Stroke Dispatch",
        questionText:
          "A client suddenly develops left facial droop, arm drift, and slurred speech at 11:05 AM WAT with BP 196/118. Required SCA II sequence?",
        options: [
          { optionKey: "A", text: "Offer cold orange juice and 2 morning BP tablets while waiting 20 minutes." },
          { optionKey: "B", text: "Keep airway safe (nothing by mouth), note exact 11:05 AM onset, call 112 + VACS RN leading with FAST + BP 196/118, and ready gate access." },
          { optionKey: "C", text: "Turn oxygen up to 10 L/min yourself." },
          { optionKey: "D", text: "Walk the client outside to get fresh air." },
        ],
        correctOptionKey: "B",
        rationale:
          "FAST stroke signs demand zero oral intake, exact onset timing, immediate 112/RN escalation, and ready entry.",
      },
      {
        id: "PC-T4-3B",
        topicLabel: "Low BP Positioning",
        questionText:
          "When BP measures 86/54 mmHg with dizziness, which position is strictly forbidden without an RN's order?",
        options: [
          { optionKey: "A", text: "Supporting the client calmly while phoning the RN." },
          { optionKey: "B", text: "Placing the client head-down with legs elevated high (Trendelenburg)." },
          { optionKey: "C", text: "Checking pulse and staying beside them." },
          { optionKey: "D", text: "Preparing exact readings for SBAR." },
        ],
        correctOptionKey: "B",
        rationale:
          "Head-down Trendelenburg posture is prohibited without RN instruction.",
      },
    ],
  },

  "t4-mentorship-audits": {
    courseId: "t4-mentorship-audits",
    tierId: "TIER_4",
    weekLabel: "Week 16 · Part A",
    weekNumber: 16,
    recommendedDays: 5,
    estimatedHours: 6,
    subjectSummary:
      "Coach junior PCA/HCA caregivers respectfully in private, model Universal VACS Beginning/Ending habits, and escalate coaching notes to the Supervising RN.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Constructive Private Coaching on Dual Shifts",
        readTimeMins: 20,
        lessonBody:
          "As a Senior Care Assistant II, junior PCA and HCA caregivers look to you as a role model. If you spot a teammate skipping the 20-second handwash, shutting a dirty tap with bare wet hands, or twisting their waist during a bed lift, step in gently WITHOUT humiliating them in front of the client or visiting relatives. Pull them aside warmly, demonstrate the proper clean habit, and log neutral coaching notes for the Supervising RN.",
        fieldExample:
          "Seeing a new PCA close a bathroom tap with bare hands, you gently hand them a fresh dry paper towel in private and demonstrate why tap barriers protect both of you.",
        keyTakeaways: [
          "Never scold junior staff in front of clients or families.",
          "Coach kindly in private and pass coaching observations to the RN.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Modeling Universal Beginning & Ending Standards",
        readTimeMins: 20,
        lessonBody:
          "Consistency beats speeches. Let junior staff watch you follow all 7 Universal Beginning steps (knock-wait, title greeting, consent, 20s handwash, paper barrier, privacy) and all 6 Ending steps (smooth linens, call device in reach, lowest bed height, curtains, handwash, factual logs) on every routine shift.",
        fieldExample:
          "Demonstrating a calm 2-minute bed-edge sit every single morning teaches safe transfer discipline faster than any lecture.",
        keyTakeaways: [
          "Model complete Beginning/Ending safety routines on every shift.",
          "Verify relief caregivers know client hazards before handover lock release.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Leadership Limits: Coaching vs. HR Discipline",
        readTimeMins: 20,
        lessonBody:
          "SCA II leaders mentor safety and quality on the floor. You never fire staff, deduct pay, or rewrite shift plans on your own. When serious boundary slips or repeated safety skips happen despite private coaching, write down exact dates and facts clearly and escalate straight to your Supervising RN and Branch Coordinator.",
        fieldExample:
          "Reporting factual shift-handover observations to RN Supervisor and Coordinator keeps discipline fair and documented.",
        keyTakeaways: [
          "Mentors guide daily quality; hiring, pay, and formal HR actions stay with Coordinators/Super Admin.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T4-4A",
        topicLabel: "Peer Coaching",
        questionText:
          "While guiding a junior caregiver on a dual shift, they wash hands for only 5 seconds and grab the dirty tap directly. How does an SCA II respond?",
        options: [
          { optionKey: "A", text: "Scold them loudly in front of the client's daughter and fire them." },
          { optionKey: "B", text: "Coach them warmly in private to repeat the 20-second scrub with a paper tap barrier, and log coaching feedback for the RN." },
          { optionKey: "C", text: "Ignore it because your shift finishes soon." },
          { optionKey: "D", text: "Post a warning in the neighborhood group chat." },
        ],
        correctOptionKey: "B",
        rationale:
          "Respectful private coaching protects client trust while maintaining high VACS hygiene standards.",
      },
      {
        id: "PC-T4-4B",
        topicLabel: "Peer Coaching",
        questionText:
          "If a junior caregiver repeats a major safety skip after coaching, what belongs strictly to Super Admin / Coordinator rather than the SCA II?",
        options: [
          { optionKey: "A", text: "Demonstrating safe 20-second handwashing." },
          { optionKey: "B", text: "Formal HR suspension, termination, or payroll deductions." },
          { optionKey: "C", text: "Showing how to lock wheelchair brakes." },
          { optionKey: "D", text: "Checking bedsheet smoothness." },
        ],
        correctOptionKey: "B",
        rationale:
          "SCA II staff mentor care quality; formal employment discipline stays with Leadership.",
      },
    ],
  },

  "t4-sbar-quality-documentation": {
    courseId: "t4-sbar-quality-documentation",
    tierId: "TIER_4",
    weekLabel: "Week 16 · Part B",
    weekNumber: 16,
    recommendedDays: 5,
    estimatedHours: 6,
    subjectSummary:
      "Protect VACS audit integrity by stopping softened or fake numbers, confirming live camera shift proofs, and keeping airtight escalation logs.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Zero-Tolerance for Falsified or 'Softened' Numbers",
        readTimeMins: 25,
        lessonBody:
          "Sometimes a caregiver fears upsetting a family and writes '120/80' instead of a dangerous 184/108 BP. That false number hides stroke danger until it is too late! During an SCA II quality check, if you find guessed or softened numbers, measure the true reading again right away, write the exact factual number, call the Supervising RN at once, and coach the junior staff that truth saves lives.",
        fieldExample:
          "Spotting '120/80' logged moments before finding 184/108 on the monitor, you verify the cuff, record 184/108 honestly, and notify the RN immediately.",
        keyTakeaways: [
          "Never alter, round down, or copy earlier wellness numbers.",
          "Honest abnormal numbers trigger life-saving RN follow-up.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Live Camera Proof & Accurate WAT Timestamps",
        readTimeMins: 20,
        lessonBody:
          "Every hygiene, meal, and arrival check relies on real-time live camera capture stamped in Nigeria time (WAT). Gallery uploads from last week, blank walls, or photographs showing unclothed clients violate both VACS audit honesty and client dignity. Verify live framing covers clean workspaces respectfully without compromising personal privacy.",
        fieldExample:
          "Live-capturing a prepared meal tray cleanly framed on the dining tray proves real care without intruding on private moments.",
        keyTakeaways: [
          "Live real-time camera capture only. Zero old gallery uploads or blank screenshots.",
          "Never photograph unclothed clients.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Closing the Loop on Red-Flag Alerts",
        readTimeMins: 20,
        lessonBody:
          "An alert logged in silence is half-finished. For any critical reading, fall, or security concern, confirm the entry shows exact WAT time, who you phoned (RN / Coordinator / 112), and the guidance returned. Keeping clear records protects clients, families, and honest caregivers.",
        fieldExample:
          "Adding '03:18 PM WAT: Notified Nurse Eunice (0806 214 6613); instructed seated rest and 15-min BP recheck' completes the safety loop.",
        keyTakeaways: [
          "Record exact WAT time, person notified, and instructions given for every red flag.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T4-5A",
        topicLabel: "Audit & Honest Logs",
        questionText:
          "Checking shift records, you realize a junior caregiver wrote 'BP 120/80' when the machine showed 184/108 so the family would stay calm. Required action?",
        options: [
          { optionKey: "A", text: "Leave 120/80 alone to avoid stress." },
          { optionKey: "B", text: "Re-check and log the true reading immediately, escalate to the Supervising RN, and coach that hiding high readings puts lives at risk." },
          { optionKey: "C", text: "Delete all care logs for that week." },
          { optionKey: "D", text: "Message the family privately without notifying the RN." },
        ],
        correctOptionKey: "B",
        rationale:
          "Accurate truth in logs lets nurses act before emergencies turn fatal.",
      },
      {
        id: "PC-T4-5B",
        topicLabel: "Live Camera Integrity",
        questionText:
          "Which photo standard protects both VACS shift verification honesty and client dignity?",
        options: [
          { optionKey: "A", text: "Old phone gallery photos taken 5 days ago." },
          { optionKey: "B", text: "Real-time live camera capture during the shift task with WAT timestamp, avoiding private unclothed moments." },
          { optionKey: "C", text: "Dark blank screenshots." },
          { optionKey: "D", text: "Photos of unclothed bathing." },
        ],
        correctOptionKey: "B",
        rationale:
          "Live camera proof with strict dignity boundaries guarantees honest shift verification.",
      },
    ],
  },

  "t4-new-topics": {
    courseId: "t4-new-topics",
    tierId: "TIER_4",
    weekLabel: "Week 16 · Video Recap",
    weekNumber: 16,
    recommendedDays: 1,
    estimatedHours: 1,
    subjectSummary:
      "Quick video recap of Level 4 unresponsive/CPR awareness, unconscious oral care, and chest-tube/transfusion escalation boundaries.",
    chapters: [
      {
        chapterId: "c1",
        chapterNumber: 1,
        title: "Unresponsive & Not Breathing: Call 112 + RN First",
        readTimeMins: 5,
        lessonBody:
          "If a client is unresponsive and not breathing normally: shout for help, call 112 and your RN Supervisor immediately, and start chest compressions ONLY if you are trained and directed by emergency guidance.",
        fieldExample:
          "Finding a collapsed, non-breathing client, call 112 and VACS Dispatch right away while following responder direction.",
        keyTakeaways: [
          "Shout for help and call 112 + RN immediately.",
          "Start chest compressions ONLY if trained and guided.",
        ],
      },
      {
        chapterId: "c2",
        chapterNumber: 2,
        title: "Oral Care for an Unconscious Client",
        readTimeMins: 5,
        lessonBody:
          "Use a soft sponge swab dampened with very little water, keep the client's head turned gently to the side, and stop immediately if coughing or choking starts. Never pour liquids into an unconscious mouth.",
        fieldExample:
          "Squeeze the sponge swab nearly dry before gently wiping lips and gums with the head angled to the side.",
        keyTakeaways: [
          "Soft sponge, very little water, head turned to the side.",
          "Stop at once if coughing or choking starts.",
        ],
      },
      {
        chapterId: "c3",
        chapterNumber: 3,
        title: "Chest Tube & Transfusion Distress Boundaries",
        readTimeMins: 5,
        lessonBody:
          "Never manage, clamp, adjust, or remove a chest tube or blood transfusion line. Keep the client safe, call 112 emergency help and the RN Supervisor immediately, and document exactly what you observed.",
        fieldExample:
          "If chills, rash, or tight breathing appear during a transfusion, stay beside the client, touch zero lines, and call emergency help + RN right away.",
        keyTakeaways: [
          "Never manage the device—recognize, keep safe, escalate to 112 + RN, and document.",
        ],
      },
    ],
    practiceChecks: [
      {
        id: "PC-T4-6A",
        topicLabel: "Unresponsive Client",
        questionText: "When a client is unresponsive and not breathing normally, what comes FIRST?",
        options: [
          { optionKey: "A", text: "Offer sips of water to wake them up." },
          { optionKey: "B", text: "Shout for help and call 112 + RN Supervisor immediately (compressions ONLY if trained and guided)." },
          { optionKey: "C", text: "Wait 15 minutes before calling." },
          { optionKey: "D", text: "Lift them onto a chair alone." },
        ],
        correctOptionKey: "B",
        rationale: "Call 112 and the RN immediately; only trained caregivers start chest compressions.",
      },
      {
        id: "PC-T4-6B",
        topicLabel: "Post-Discharge Devices",
        questionText: "If a client with a chest tube or blood transfusion shows sudden distress, what must you NEVER do?",
        options: [
          { optionKey: "A", text: "Keep the client safe and calm." },
          { optionKey: "B", text: "Call 112 and the RN Supervisor immediately." },
          { optionKey: "C", text: "Clamp, adjust, or disconnect the device yourself." },
          { optionKey: "D", text: "Document exactly what you observed." },
        ],
        correctOptionKey: "C",
        rationale: "Never manage chest tubes or blood transfusions—escalate immediately to emergency care and the RN.",
      },
    ],
  },
};

export const STUDY_LIBRARY_UNITS: Record<string, StudyLibrarySubjectUnit> = Object.fromEntries(
  Object.entries(RAW_STUDY_LIBRARY_UNITS).map(([courseId, unit]) => {
    const topics = Array.from(
      new Set(
        TIERED_ACADEMY_QUESTIONS.filter((q) => q.courseId === courseId)
          .map((q) => q.topicLabel)
          .filter((t): t is string => Boolean(t))
      )
    );
    return [
      courseId,
      {
        ...unit,
        examTopicsCovered: topics,
      },
    ];
  })
);

export const COURSE_PROGRAM_SUMMARY = {
  totalWeeks: 16,
  totalMonthsLabel: "3–4 Months (16 Weeks)",
  defaultChaptersPerDay: 1,
  fastChaptersPerDay: 5,
  expressDaysPerSubject: 1,
  expressTotalDays: Object.keys(STUDY_LIBRARY_UNITS).length,
  expressDurationLabel: "5 Chapters / Day (Fast Pace)",
  defaultPaceLabel: "1 Chapter / Day (Default Pace)",
  unlimitedPaceLabel: "Unlimited Pace (Self-Paced)",
  totalSubjects: Object.keys(STUDY_LIBRARY_UNITS).length,
  totalChapters: Object.values(STUDY_LIBRARY_UNITS).reduce((sum, u) => sum + u.chapters.length, 0),
  totalHours: Object.values(STUDY_LIBRARY_UNITS).reduce((sum, u) => sum + u.estimatedHours, 0),
  weeksByTier: {
    TIER_1: "Weeks 1–4 (~1 Month)",
    TIER_2: "Weeks 5–8 (~1 Month)",
    TIER_3: "Weeks 9–12 (~1 Month)",
    TIER_4: "Weeks 13–16 (~1 Month)",
  } as Record<AcademyTierId, string>,
  tuitionTotalNgn: ACADEMY_TIERS.reduce((sum, t) => sum + t.publicTuitionNgn, 0),
};

export function sanitizeStudyLibraryForClient(): Record<string, SanitizedStudyLibraryUnit> {
  const sanitized: Record<string, SanitizedStudyLibraryUnit> = {};
  for (const [courseId, unit] of Object.entries(STUDY_LIBRARY_UNITS)) {
    sanitized[courseId] = {
      ...unit,
      practiceChecks: unit.practiceChecks.map((pq) => ({
        id: pq.id,
        topicLabel: pq.topicLabel,
        questionText: pq.questionText,
        options: pq.options,
      })),
    };
  }
  return sanitized;
}

export function formatWaitDurationDaysHours(ms: number): string {
  if (ms <= 0) return "Now";
  const totalHours = Math.ceil(ms / 3600000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days >= 1) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  return `${Math.max(1, hours)}h`;
}
