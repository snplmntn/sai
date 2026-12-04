// SAI's page tools. The route declares them for the model; the browser runs them
// (components/sai.tsx), so none has an `execute`. Each returns a short result string.

import { jsonSchema, tool, type InferUITools, type UIMessage } from "ai";
import {
  AGENTS,
  AWARDS,
  EDUCATION,
  EXPERIENCE,
  HONORS,
  PROJECTS,
  SAI_TARGETS,
  SECTIONS,
  type SectionId,
} from "@/lib/portfolio";

// "recruiter": the user message is a job description, answered as "How Sean fits".
export type SaiMode = "chat" | "recruiter";

export type SaiMetadata = { mode?: SaiMode };

// What a person reads for each highlight target, in the transcript and in the prompt.
export const TARGET_LABELS: Record<string, string> = Object.fromEntries([
  ...AGENTS.map((a) => [a.id, a.name]),
  ...EXPERIENCE.map((e) => [e.id, `${e.company}, ${e.role}`]),
  ...PROJECTS.map((p) => [p.id, p.title]),
  ...AWARDS.map((a) => [a.id, a.title]),
  ...HONORS.map((h) => [h.id, h.title]),
  ...EDUCATION.map((e) => [e.id, e.school]),
]);

export function sectionLabel(id: string): string {
  return SECTIONS.find((s) => s.id === id)?.label ?? id;
}

const resultString = jsonSchema<string>({ type: "string" });

export const saiTools = {
  showSection: tool({
    description: "Smooth-scroll the visitor's page to a section.",
    inputSchema: jsonSchema<{ section: SectionId }>({
      type: "object",
      properties: { section: { type: "string", enum: SECTIONS.map((s) => s.id) } },
      required: ["section"],
      additionalProperties: false,
    }),
    outputSchema: resultString,
  }),
  highlight: tool({
    description:
      "Scroll to one item on the page (a role, project, agent, award or school) and flash it, so the visitor sees the evidence for what you just said.",
    inputSchema: jsonSchema<{ target: string }>({
      type: "object",
      properties: { target: { type: "string", enum: SAI_TARGETS } },
      required: ["target"],
      additionalProperties: false,
    }),
    outputSchema: resultString,
  }),
  downloadResume: tool({
    description: "Start the download of Sean's résumé PDF in the visitor's browser.",
    inputSchema: jsonSchema<Record<string, never>>({ type: "object", properties: {}, additionalProperties: false }),
    outputSchema: resultString,
  }),
  bookCall: tool({
    description: "Open Sean's Calendly booking page in a new tab.",
    inputSchema: jsonSchema<Record<string, never>>({ type: "object", properties: {}, additionalProperties: false }),
    outputSchema: resultString,
  }),
  draftEmail: tool({
    description:
      "Show the visitor a draft email to Sean, with a button that opens it in their own email app. It sends nothing.",
    inputSchema: jsonSchema<{ subject: string; body: string }>({
      type: "object",
      properties: { subject: { type: "string" }, body: { type: "string" } },
      required: ["subject", "body"],
      additionalProperties: false,
    }),
    outputSchema: resultString,
  }),
};

export type SaiMessage = UIMessage<SaiMetadata, never, InferUITools<typeof saiTools>>;
