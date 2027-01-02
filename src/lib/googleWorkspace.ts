import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from "firebase/auth";
import { auth } from "./firebase";

export const WORKSPACE_SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/forms.body",
  "https://www.googleapis.com/auth/forms.responses.readonly",
  "https://www.googleapis.com/auth/meetings.space.created",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/contacts",
] as const;

const googleProvider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  googleProvider.addScope(scope);
}
googleProvider.setCustomParameters({
  prompt: "select_account",
});

// Keep Workspace access token strictly in memory (never localStorage or sessionStorage)
let cachedAccessToken: string | null = null;
let isSigningIn = false;

export const initWorkspaceAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export const signInGoogleWorkspace = async (): Promise<{
  user: User;
  accessToken: string;
}> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        "Google did not return permission to access Sheets and Forms. Please try again and allow access."
      );
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getWorkspaceAccessToken = (): string | null => cachedAccessToken;

export const clearWorkspaceAccessToken = () => {
  cachedAccessToken = null;
};

export class WorkspaceApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function workspaceFetch<T = any>(
  url: string,
  accessToken: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    clearWorkspaceAccessToken();
    throw new WorkspaceApiError(
      "Your Google connection expired. Please sign in with Google again.",
      401
    );
  }

  let data: any = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }

  if (!res.ok) {
    const apiMessage =
      data?.error?.message ||
      data?.message ||
      `Google request failed (status ${res.status}).`;
    throw new WorkspaceApiError(apiMessage, res.status);
  }

  return data as T;
}

export function extractGoogleFormId(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return "";
  const match = trimmed.match(/\/forms\/d\/([a-zA-Z0-9_-]+)/);
  if (match?.[1]) return match[1];
  const shortMatch = trimmed.match(/\/d\/e\/([a-zA-Z0-9_-]+)/);
  if (shortMatch?.[1]) return shortMatch[1];
  return trimmed.replace(/[^a-zA-Z0-9_-]/g, "");
}

export function extractSpreadsheetId(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return "";
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (match?.[1]) return match[1];
  return trimmed.replace(/[^a-zA-Z0-9_-]/g, "");
}

export function isSafeGoogleUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && parsed.hostname.endsWith("google.com");
  } catch {
    return false;
  }
}

export type FeedbackFormTemplateId = "FAMILY_CARE" | "ACADEMY_STUDENT" | "STAFF_PULSE";

interface FormQuestionSpec {
  title: string;
  required: boolean;
  type: "SCALE_5" | "CHOICE" | "PARAGRAPH" | "TEXT";
  options?: string[];
  lowLabel?: string;
  highLabel?: string;
}

export const FEEDBACK_FORM_TEMPLATES: Record<
  FeedbackFormTemplateId,
  {
    id: FeedbackFormTemplateId;
    label: string;
    title: string;
    description: string;
    questions: FormQuestionSpec[];
  }
> = {
  FAMILY_CARE: {
    id: "FAMILY_CARE",
    label: "Family & Client Care Feedback",
    title: "VACS Family Care Feedback Form",
    description:
      "Thank you for trusting Visiting Angels Caregivers Solutions. Share how we are doing so we can make care even better for your family.",
    questions: [
      {
        title: "Your Name (Optional)",
        required: false,
        type: "TEXT",
      },
      {
        title: "Overall, how happy are you with VACS care?",
        required: true,
        type: "SCALE_5",
        lowLabel: "Needs work",
        highLabel: "Very happy",
      },
      {
        title: "How easy was our website or care team to use?",
        required: true,
        type: "SCALE_5",
        lowLabel: "Difficult",
        highLabel: "Very easy",
      },
      {
        title: "Which service are you giving feedback on?",
        required: false,
        type: "CHOICE",
        options: [
          "Daily home visits",
          "Live-in care",
          "Call-in respite care",
          "Website signup / billing",
        ],
      },
      {
        title: "What went well or what should we improve?",
        required: false,
        type: "PARAGRAPH",
      },
      {
        title: "Would you recommend VACS to another family?",
        required: true,
        type: "CHOICE",
        options: ["Yes, definitely", "Maybe", "Not yet"],
      },
    ],
  },
  ACADEMY_STUDENT: {
    id: "ACADEMY_STUDENT",
    label: "E-Academy Student Feedback",
    title: "VACS E-Academy Student Feedback Form",
    description:
      "Tell us how your lessons, videos, and portal experience feel so we can improve Cohort 1 and future classes.",
    questions: [
      {
        title: "Student Name or Email (Optional)",
        required: false,
        type: "TEXT",
      },
      {
        title: "How clear are the lessons and videos?",
        required: true,
        type: "SCALE_5",
        lowLabel: "Confusing",
        highLabel: "Very clear",
      },
      {
        title: "How smooth is the student portal on your phone?",
        required: true,
        type: "SCALE_5",
        lowLabel: "Slow or hard",
        highLabel: "Very smooth",
      },
      {
        title: "Which level are you taking right now?",
        required: false,
        type: "CHOICE",
        options: ["Level 1 (PCA)", "Level 2 (HCA)", "Level 3 (SCA I)", "Level 4 (SCA II)"],
      },
      {
        title: "What should we fix or add to help you learn better?",
        required: false,
        type: "PARAGRAPH",
      },
    ],
  },
  STAFF_PULSE: {
    id: "STAFF_PULSE",
    label: "Staff & Caregiver Pulse",
    title: "VACS Staff & Caregiver Feedback Form",
    description:
      "Share quick feedback about shifts, app tools, and team support. Your ideas help everyone work safely and smoothly.",
    questions: [
      {
        title: "Your Role",
        required: true,
        type: "CHOICE",
        options: [
          "Caregiver (PCA / HCA / SCA)",
          "Registered Nurse (RN)",
          "State Coordinator",
          "HR / Admin / Academy",
        ],
      },
      {
        title: "How clear are your shift updates and tasks in the app?",
        required: true,
        type: "SCALE_5",
        lowLabel: "Unclear",
        highLabel: "Very clear",
      },
      {
        title: "How supported do you feel by the VACS team?",
        required: true,
        type: "SCALE_5",
        lowLabel: "Needs more support",
        highLabel: "Well supported",
      },
      {
        title: "What one thing would make your work easier?",
        required: false,
        type: "PARAGRAPH",
      },
    ],
  },
};

export interface GoogleFormSummary {
  formId: string;
  title: string;
  description: string;
  responderUri: string;
  editUrl: string;
  questions: Array<{ questionId: string; title: string; type: string }>;
}

export interface GoogleFormResponseRow {
  responseId: string;
  createTime: string;
  lastSubmittedTime: string;
  respondentEmail: string;
  answersByQuestionId: Record<string, string>;
}

export async function createVacsFeedbackForm(
  accessToken: string,
  templateId: FeedbackFormTemplateId
): Promise<GoogleFormSummary> {
  const tpl = FEEDBACK_FORM_TEMPLATES[templateId];
  const created = await workspaceFetch<any>(
    "https://forms.googleapis.com/v1/forms",
    accessToken,
    {
      method: "POST",
      body: JSON.stringify({
        info: {
          title: tpl.title,
          documentTitle: tpl.title,
        },
      }),
    }
  );

  const formId = String(created.formId || "");
  if (!formId) {
    throw new WorkspaceApiError("Google did not return a form ID.", 500);
  }
  const safeFormId = encodeURIComponent(formId.trim());

  const requests: any[] = [
    {
      updateFormInfo: {
        info: {
          description: tpl.description,
        },
        updateMask: "description",
      },
    },
  ];

  tpl.questions.forEach((q, index) => {
    const question: any = { required: q.required };
    if (q.type === "SCALE_5") {
      question.scaleQuestion = {
        low: 1,
        high: 5,
        lowLabel: q.lowLabel || "Low",
        highLabel: q.highLabel || "High",
      };
    } else if (q.type === "CHOICE") {
      question.choiceQuestion = {
        type: "RADIO",
        options: (q.options || []).map((val) => ({ value: val })),
        shuffle: false,
      };
    } else if (q.type === "PARAGRAPH") {
      question.textQuestion = { paragraph: true };
    } else {
      question.textQuestion = { paragraph: false };
    }

    requests.push({
      createItem: {
        item: {
          title: q.title,
          questionItem: { question },
        },
        location: { index },
      },
    });
  });

  await workspaceFetch<any>(
    `https://forms.googleapis.com/v1/forms/${safeFormId}:batchUpdate`,
    accessToken,
    {
      method: "POST",
      body: JSON.stringify({ requests }),
    }
  );

  return getGoogleForm(accessToken, formId);
}

export async function getGoogleForm(
  accessToken: string,
  formId: string
): Promise<GoogleFormSummary> {
  const safeFormId = encodeURIComponent(formId.trim());
  const data = await workspaceFetch<any>(
    `https://forms.googleapis.com/v1/forms/${safeFormId}`,
    accessToken
  );

  const questions: GoogleFormSummary["questions"] = [];
  for (const item of data.items || []) {
    const q = item?.questionItem?.question;
    if (q?.questionId) {
      let type = "TEXT";
      if (q.scaleQuestion) type = "SCALE";
      else if (q.choiceQuestion) type = "CHOICE";
      else if (q.textQuestion?.paragraph) type = "PARAGRAPH";
      questions.push({
        questionId: String(q.questionId),
        title: String(item.title || "Untitled question"),
        type,
      });
    }
  }

  return {
    formId: String(data.formId || formId),
    title: String(data.info?.title || "Google Form"),
    description: String(data.info?.description || ""),
    responderUri: String(data.responderUri || ""),
    editUrl: `https://docs.google.com/forms/d/${safeFormId}/edit`,
    questions,
  };
}

export async function getFormResponses(
  accessToken: string,
  formId: string
): Promise<GoogleFormResponseRow[]> {
  const safeFormId = encodeURIComponent(formId.trim());
  const data = await workspaceFetch<any>(
    `https://forms.googleapis.com/v1/forms/${safeFormId}/responses?pageSize=100`,
    accessToken
  );

  const list = Array.isArray(data.responses) ? data.responses : [];
  return list.map((r: any) => {
    const answersByQuestionId: Record<string, string> = {};
    const answers = r.answers || {};
    for (const [qId, ans] of Object.entries<any>(answers)) {
      const vals = ans?.textAnswers?.answers;
      if (Array.isArray(vals)) {
        answersByQuestionId[qId] = vals.map((v: any) => String(v?.value || "")).join(", ");
      }
    }
    return {
      responseId: String(r.responseId || ""),
      createTime: String(r.createTime || ""),
      lastSubmittedTime: String(r.lastSubmittedTime || r.createTime || ""),
      respondentEmail: String(r.respondentEmail || ""),
      answersByQuestionId,
    };
  });
}

export interface SpreadsheetMeta {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: Array<{ sheetId: number; title: string }>;
}

export async function createFeedbackSpreadsheet(
  accessToken: string,
  title: string
): Promise<SpreadsheetMeta> {
  const data = await workspaceFetch<any>(
    "https://sheets.googleapis.com/v4/spreadsheets",
    accessToken,
    {
      method: "POST",
      body: JSON.stringify({
        properties: { title: title.trim() || "VACS Platform Feedback" },
        sheets: [{ properties: { title: "Feedback Responses" } }],
      }),
    }
  );
  return {
    spreadsheetId: String(data.spreadsheetId || ""),
    title: String(data.properties?.title || title),
    spreadsheetUrl: String(data.spreadsheetUrl || ""),
    sheets: (data.sheets || []).map((s: any) => ({
      sheetId: Number(s.properties?.sheetId || 0),
      title: String(s.properties?.title || ""),
    })),
  };
}

export async function getSpreadsheetMeta(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMeta> {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const data = await workspaceFetch<any>(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`,
    accessToken
  );
  return {
    spreadsheetId: String(data.spreadsheetId || spreadsheetId),
    title: String(data.properties?.title || "Google Sheet"),
    spreadsheetUrl: String(
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${safeId}/edit`
    ),
    sheets: (data.sheets || []).map((s: any) => ({
      sheetId: Number(s.properties?.sheetId || 0),
      title: String(s.properties?.title || ""),
    })),
  };
}

export async function readSheetRange(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string
): Promise<string[][]> {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const escapedTab = sheetTitle.replace(/'/g, "''");
  const range = encodeURIComponent(`'${escapedTab}'!A1:Z50`);
  const data = await workspaceFetch<any>(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${range}`,
    accessToken
  );
  return Array.isArray(data.values) ? data.values : [];
}

export async function appendRowsToSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  rows: string[][]
): Promise<{ updatedRows: number }> {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const escapedTab = sheetTitle.replace(/'/g, "''");
  const range = encodeURIComponent(`'${escapedTab}'!A1`);
  const data = await workspaceFetch<any>(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: "POST",
      body: JSON.stringify({ values: rows }),
    }
  );
  return {
    updatedRows: Number(data?.updates?.updatedRows || rows.length),
  };
}

// --- Google Meet API (v2) ---
export interface MeetSpaceResult {
  name: string;
  meetingUri: string;
  meetingCode: string;
}

export async function createMeetSpace(
  accessToken: string
): Promise<MeetSpaceResult> {
  const data = await workspaceFetch<any>(
    "https://meet.googleapis.com/v2/spaces",
    accessToken,
    {
      method: "POST",
      body: JSON.stringify({}),
    }
  );
  return {
    name: String(data.name || ""),
    meetingUri: String(data.meetingUri || ""),
    meetingCode: String(data.meetingCode || ""),
  };
}

// --- Google Calendar API (v3) with automatic Google Meet link ---
export interface CalendarMeetEvent {
  id: string;
  summary: string;
  description: string;
  startIso: string;
  endIso: string;
  htmlLink: string;
  meetingUri: string;
  attendees: string[];
}

function mapCalendarEvent(item: any): CalendarMeetEvent {
  const entryPoints: any[] = Array.isArray(item?.conferenceData?.entryPoints)
    ? item.conferenceData.entryPoints
    : [];
  const videoEntry = entryPoints.find((ep) => ep?.entryPointType === "video");
  const meetingUri = String(videoEntry?.uri || item?.hangoutLink || "");
  return {
    id: String(item?.id || ""),
    summary: String(item?.summary || "Untitled meeting"),
    description: String(item?.description || ""),
    startIso: String(item?.start?.dateTime || item?.start?.date || ""),
    endIso: String(item?.end?.dateTime || item?.end?.date || ""),
    htmlLink: String(item?.htmlLink || ""),
    meetingUri,
    attendees: Array.isArray(item?.attendees)
      ? item.attendees.map((a: any) => String(a?.email || "")).filter(Boolean)
      : [],
  };
}

export async function listUpcomingCalendarEvents(
  accessToken: string
): Promise<CalendarMeetEvent[]> {
  const timeMin = encodeURIComponent(new Date().toISOString());
  const data = await workspaceFetch<any>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&timeMin=${timeMin}&maxResults=25`,
    accessToken
  );
  const items = Array.isArray(data.items) ? data.items : [];
  return items.map(mapCalendarEvent);
}

export async function scheduleMeetEvent(
  accessToken: string,
  input: {
    summary: string;
    description?: string;
    startDateTimeIso: string;
    endDateTimeIso: string;
    attendeeEmails?: string[];
  }
): Promise<CalendarMeetEvent> {
  const requestId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `vacs-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const attendees = (input.attendeeEmails || [])
    .map((e) => e.trim())
    .filter((e) => e.includes("@"))
    .map((email) => ({ email }));

  const body: Record<string, any> = {
    summary: input.summary.trim() || "VACS Google Meet Call",
    description: String(input.description || "").trim(),
    start: { dateTime: input.startDateTimeIso, timeZone: "Africa/Lagos" },
    end: { dateTime: input.endDateTimeIso, timeZone: "Africa/Lagos" },
    conferenceData: {
      createRequest: {
        requestId,
        conferenceSolutionKey: { type: "hangoutsMeet" },
      },
    },
  };
  if (attendees.length > 0) {
    body.attendees = attendees;
  }

  const data = await workspaceFetch<any>(
    "https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1",
    accessToken,
    {
      method: "POST",
      body: JSON.stringify(body),
    }
  );
  return mapCalendarEvent(data);
}

export async function deleteCalendarEvent(
  accessToken: string,
  eventId: string
): Promise<void> {
  const safeEventId = encodeURIComponent(eventId.trim());
  if (!safeEventId) {
    throw new WorkspaceApiError("Invalid calendar event ID.", 400);
  }
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${safeEventId}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (res.status === 401) {
    clearWorkspaceAccessToken();
    throw new WorkspaceApiError(
      "Your Google connection expired. Please sign in with Google again.",
      401
    );
  }
  if (!res.ok && res.status !== 204) {
    throw new WorkspaceApiError(`Could not cancel meeting (status ${res.status}).`, res.status);
  }
}

// --- Google Contacts / People API (v1) ---
export interface GoogleContactItem {
  resourceName: string;
  etag: string;
  displayName: string;
  email: string;
  phone: string;
  organization: string;
  notes: string;
}

function isValidPeopleResourceName(name: string): boolean {
  return /^people\/[a-zA-Z0-9_-]+$/.test(name.trim());
}

function mapPersonToContact(person: any): GoogleContactItem {
  const names = Array.isArray(person?.names) ? person.names : [];
  const emails = Array.isArray(person?.emailAddresses) ? person.emailAddresses : [];
  const phones = Array.isArray(person?.phoneNumbers) ? person.phoneNumbers : [];
  const orgs = Array.isArray(person?.organizations) ? person.organizations : [];
  const bios = Array.isArray(person?.biographies) ? person.biographies : [];
  return {
    resourceName: String(person?.resourceName || ""),
    etag: String(person?.etag || ""),
    displayName: String(names[0]?.displayName || names[0]?.givenName || emails[0]?.value || "Unnamed Contact"),
    email: String(emails[0]?.value || ""),
    phone: String(phones[0]?.value || ""),
    organization: String(orgs[0]?.name || ""),
    notes: String(bios[0]?.value || ""),
  };
}

export async function listGoogleContacts(
  accessToken: string
): Promise<GoogleContactItem[]> {
  const data = await workspaceFetch<any>(
    "https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers,organizations,biographies&pageSize=100&sortOrder=FIRST_NAME_ASCENDING",
    accessToken
  );
  const connections = Array.isArray(data.connections) ? data.connections : [];
  return connections
    .map(mapPersonToContact)
    .filter((c: GoogleContactItem) => Boolean(c.resourceName));
}

export async function createGoogleContact(
  accessToken: string,
  input: {
    fullName: string;
    email?: string;
    phone?: string;
    organization?: string;
    notes?: string;
  }
): Promise<GoogleContactItem> {
  const parts = input.fullName.trim().split(/\s+/).filter(Boolean);
  const givenName = parts[0] || input.fullName.trim();
  const familyName = parts.length > 1 ? parts.slice(1).join(" ") : "";

  const payload: Record<string, any> = {
    names: [{ givenName, ...(familyName ? { familyName } : {}) }],
  };
  if (input.email?.trim()) {
    payload.emailAddresses = [{ value: input.email.trim() }];
  }
  if (input.phone?.trim()) {
    payload.phoneNumbers = [{ value: input.phone.trim() }];
  }
  if (input.organization?.trim()) {
    payload.organizations = [{ name: input.organization.trim() }];
  }
  if (input.notes?.trim()) {
    payload.biographies = [{ value: input.notes.trim(), contentType: "TEXT_PLAIN" }];
  }

  const data = await workspaceFetch<any>(
    "https://people.googleapis.com/v1/people:createContact?personFields=names,emailAddresses,phoneNumbers,organizations,biographies",
    accessToken,
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  return mapPersonToContact(data);
}

export async function updateGoogleContactNotes(
  accessToken: string,
  contact: GoogleContactItem,
  nextNotes: string
): Promise<GoogleContactItem> {
  if (!isValidPeopleResourceName(contact.resourceName)) {
    throw new WorkspaceApiError("Invalid Google Contact ID.", 400);
  }
  const safePath = contact.resourceName.trim();
  const data = await workspaceFetch<any>(
    `https://people.googleapis.com/v1/${safePath}:updateContact?updatePersonFields=biographies&personFields=names,emailAddresses,phoneNumbers,organizations,biographies`,
    accessToken,
    {
      method: "PATCH",
      body: JSON.stringify({
        etag: contact.etag,
        biographies: [{ value: nextNotes.trim(), contentType: "TEXT_PLAIN" }],
      }),
    }
  );
  return mapPersonToContact(data);
}

export async function deleteGoogleContact(
  accessToken: string,
  resourceName: string
): Promise<void> {
  if (!isValidPeopleResourceName(resourceName)) {
    throw new WorkspaceApiError("Invalid Google Contact ID.", 400);
  }
  const safePath = resourceName.trim();
  const res = await fetch(
    `https://people.googleapis.com/v1/${safePath}:deleteContact`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (res.status === 401) {
    clearWorkspaceAccessToken();
    throw new WorkspaceApiError(
      "Your Google connection expired. Please sign in with Google again.",
      401
    );
  }
  if (!res.ok && res.status !== 200 && res.status !== 204) {
    throw new WorkspaceApiError(`Could not remove contact (status ${res.status}).`, res.status);
  }
}
