import type { Enums, Tables } from "@/lib/database.types";

type LessonRecord = Pick<Tables<"lessons">, "id" | "title" | "body" | "status">;
type LessonId = "data-ownership" | "business-glossary" | "quality-rules";

export type LessonPreview = Omit<LessonRecord, "id"> & {
  id: LessonId;
  duration: string;
  released: boolean;
};

export const lessons: readonly LessonPreview[] = [
  {
    id: "data-ownership",
    title: "Data ownership and stewardship",
    body: "A data owner is accountable for decisions about a data asset. A steward turns those decisions into daily practices by maintaining definitions, monitoring quality and escalating issues. Use the template to assign both roles to a customer dataset.",
    status: "published",
    duration: "12 min",
    released: true,
  },
  {
    id: "business-glossary",
    title: "Building a business glossary",
    body: "Start with one business term. Record who owns it, how it is calculated and where it is used. Then compare how two teams use the same term and agree on a definition they can both apply.",
    status: "published",
    duration: "16 min",
    released: true,
  },
  {
    id: "quality-rules",
    title: "Defining data quality rules",
    body: "",
    status: "published",
    duration: "20 min",
    released: false,
  },
];

export const programmes = {
  governance: {
    title: "Data Governance Programme",
    mode: "instructor_led" as Enums<"learning_mode">,
    amountMinor: 24900,
    currency: "GBP",
  },
};

export const schedule = [
  {
    id: "governance-workshop",
    title: "Data governance clinic",
    date: "2026-12-10",
    day: "Thu",
    startsAt: "2026-12-10T18:00:00Z",
    endsAt: "2026-12-10T19:00:00Z",
    format: "Live workshop",
    description: "Bring one ownership or stewardship question to discuss with the cohort. Review the data ownership worksheet before the session.",
    calendarFile: "/academy/governance-clinic.ics",
    joinUrl: undefined as string | undefined,
  },
  {
    id: "ownership-assignment",
    title: "Ownership worksheet",
    date: "2026-12-14",
    day: "Mon",
    startsAt: "2026-12-14T17:00:00Z",
    endsAt: undefined,
    format: "Assignment",
    description: "Map a dataset to an accountable owner, an operational steward and an escalation route.",
    calendarFile: "/academy/ownership-assignment.ics",
    joinUrl: undefined as string | undefined,
  },
] as const;

export const resources = [
  {
    title: "Data ownership worksheet",
    description: "Document owners, stewards and escalation routes.",
    url: "/academy/data-ownership-worksheet.pdf",
    type: "Worksheet",
  },
  {
    title: "Business glossary starter",
    description: "Capture terms, definitions, examples and owners.",
    url: "/academy/business-glossary.csv",
    type: "Template",
  },
] as const;

export const cohortRows = [
  { cohort: "December 2026", name: "Amara Okafor", work: "Ownership worksheet", state: "Ready for review" },
  { cohort: "December 2026", name: "Tom Bennett", work: "Ownership worksheet", state: "Draft" },
  { cohort: "November 2026", name: "Nadia Khan", work: "Business glossary", state: "Reviewed" },
];

export const orderRows = [
  { reference: "DEMO-1042", name: "Amara Okafor", programme: "Data Governance Programme", payment: "Paid", access: "Awaiting approval" },
  { reference: "DEMO-1039", name: "Tom Bennett", programme: "Data Governance Programme", payment: "Paid", access: "Active" },
  { reference: "DEMO-1033", name: "Nadia Khan", programme: "Data Governance Programme", payment: "Pending", access: "Pending" },
];

export const academyWebsite = "https://savvysphere-academy.statelyberet16.chatgpt.site/";
